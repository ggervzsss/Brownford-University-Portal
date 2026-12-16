package edu.brownford;

import static edu.brownford.Registry.*;

import java.math.*;
import java.security.Principal;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
class Grading {
  private final Registry r;

  Grading(Registry r) {
    this.r = r;
  }

  private static final Set<String> VALUES =
      Set.of(
          "1.00", "1.25", "1.50", "1.75", "2.00", "2.25", "2.50", "2.75", "3.00", "5.00", "INC",
          "DRP");

  static boolean passed(String result) {
    return result != null && Character.isDigit(result.charAt(0)) && Double.parseDouble(result) <= 3;
  }

  record Marks(String midterm, String finals) {
    String result() {
      require(
          midterm != null
              && VALUES.contains(midterm)
              && (finals == null || VALUES.contains(finals)),
          "Choose a valid midterm and optional final mark.");
      if (finals == null) return null;
      for (String special : List.of("DRP", "INC"))
        if (midterm.equals(special) || finals.equals(special)) return special;
      return new BigDecimal(midterm)
          .add(new BigDecimal(finals))
          .divide(BigDecimal.TWO, 2, RoundingMode.HALF_UP)
          .toPlainString();
    }
  }

  @PutMapping("/api/faculty/grades/{id}")
  @Transactional
  void grade(Principal p, @PathVariable String id, @RequestBody Marks marks) {
    r.lock();
    var row =
        r.one(
            """
            select g.enrollment,e.student,o.course from registrations g join enrollments e on e.id=g.enrollment
            join offerings o on o.id=g.offering where g.id=? and o.faculty=? and e.status in ('APPROVED','COMPLETED')
            """,
            id,
            p.getName());
    String result = marks.result();
    require(
        result != null
            || r.count("select count(*) from registrations where id=? and result is not null", id)
                == 0,
        "A published final grade cannot be cleared.");
    r.update(
        "update registrations set midterm=?,finals=?,result=? where id=?",
        marks.midterm(),
        marks.finals(),
        result,
        id);
    if (r.count(
            "select count(*) from registrations where enrollment=? and result is null",
            row.get("enrollment"))
        == 0)
      r.update("update enrollments set status='COMPLETED' where id=?", row.get("enrollment"));
    r.event(p.getName(), "Updated " + row.get("course") + " grade for " + row.get("student"));
    r.notifyUser(
        (String) row.get("student"),
        "A grade is available for " + row.get("course") + ".",
        "grades");
  }
}
