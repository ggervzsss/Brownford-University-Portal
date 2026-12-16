package edu.brownford.records;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Transactional
class AcademicRecords {
  final Registry r;
  final Performance performance;

  AcademicRecords(Registry r, Performance performance) {
    this.r = r;
    this.performance = performance;
  }

  @GetMapping("/student/records")
  Performance.Transcript mine(Principal p) {
    return performance.transcript(p.getName());
  }

  @GetMapping("/admin/records/{student}")
  Performance.Transcript review(@PathVariable String student) {
    return performance.transcript(student);
  }

  record Credit(@NotBlank String course, @NotBlank @Size(max = 600) String reason) {}

  @PostMapping("/admin/records/{student}/credits")
  void credit(Principal p, @PathVariable String student, @Valid @RequestBody Credit a) {
    r.one("select id from accounts where id=? and kind='STUDENT' for update", student);
    require(
        !performance.transcript(student).completed().contains(a.course), "Credit already earned.");
    require(
        r.count(
                "select count(*) from enrollments e join registrations g on g.enrollment=e.id join"
                    + " offerings o on g.offering=o.id where e.student=? and o.course=? and"
                    + " e.status in ('APPROVED','PENDING')",
                student,
                a.course)
            == 0,
        "Resolve active enrollment first.");
    require(
        r.update(
                "insert into credits(id,student,course,units,title,reason,actor) select"
                    + " ?,a.id,p.course,p.units,p.title,?,? from accounts a join plan p on"
                    + " a.curriculum=p.curriculum where a.id=? and p.course=?",
                id(),
                a.reason,
                p.getName(),
                student,
                a.course)
            == 1,
        "Select a course in the assigned curriculum.");
    r.audit(p.getName(), "CREDIT", "accounts", student, "Credited " + a.course, a.reason);
    r.notifyUser(student, "Credit recorded for " + a.course + ".", "grades", a.course);
  }

  @GetMapping("/admin/plan/{id}")
  Map<String, Object> plan(@PathVariable String id) {
    boolean draft =
        "DRAFT".equals(r.one("select status from curricula where id=?", id).get("status"));
    return Map.of(
        "courses",
        r.rows(
            """
            select p.id,p.course,p.level_no,p.semester,p.mandatory,coalesce(p.title,k.name) as title,coalesce(p.units,k.units) as units
            from plan p join courses k on p.course=k.id where p.curriculum=? order by p.level_no,p.semester,p.course
            """,
            id),
        "rules",
        r.rows(
            draft
                ? "select d.* from dependencies d join plan p on d.course=p.course where"
                      + " p.curriculum=?"
                : "select p.course,d.* from plan p join plan_rules d on d.assignment=p.id where"
                      + " p.curriculum=?",
            id));
  }
}
