package edu.brownford.grades;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.*;
import java.security.Principal;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
public class Grading {
  private final Registry r;

  Grading(Registry r) {
    this.r = r;
  }

  private static final Set<String> VALUES =
      Set.of(
          "1.00", "1.25", "1.50", "1.75", "2.00", "2.25", "2.50", "2.75", "3.00", "5.00", "INC",
          "DRP");

  public record Marks(String midterm, String finals) {
    public String result() {
      return result(50);
    }

    String result(int weight) {
      require(
          midterm != null
              && VALUES.contains(midterm)
              && (finals == null || VALUES.contains(finals)),
          "Choose a valid midterm and optional final mark.");
      if (finals == null) return null;
      for (String special : List.of("DRP", "INC"))
        if (midterm.equals(special) || finals.equals(special)) return special;
      return new BigDecimal(midterm)
          .multiply(BigDecimal.valueOf(weight))
          .add(new BigDecimal(finals).multiply(BigDecimal.valueOf(100 - weight)))
          .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP)
          .toPlainString();
    }
  }

  record Entry(@NotBlank String id, @NotNull Integer revision, String midterm, String finals) {}

  record Sheet(
      @NotNull @Pattern(regexp = "DRAFT|SUBMITTED|PUBLISHED") String state,
      @NotEmpty @Size(max = 1000) List<@Valid @NotNull Entry> entries) {}

  @PutMapping("/api/faculty/grades")
  @Transactional
  void grade(Principal p, @Valid @RequestBody Sheet sheet) {
    for (var entry : sheet.entries.stream().sorted(Comparator.comparing(Entry::id)).toList()) {
      var row =
          r.one(
              """
              select g.*,e.student,e.status,o.course,o.faculty,t.closed,(current_date<=t.grade_due) as timely
              from registrations g join enrollments e on e.id=g.enrollment join offerings o on o.id=g.offering
              join terms t on t.academic_year=e.academic_year and t.semester=e.semester
              where g.id=? and o.faculty=? and e.status in ('APPROVED','COMPLETED')
              """,
              entry.id,
              p.getName());
      require(
          !(boolean) row.get("closed") && (boolean) row.get("timely"),
          "The grade submission window has closed.");
      require(
          !"PUBLISHED".equals(row.get("grade_state")),
          "Published grades require a correction request.");
      require(
          !"PUBLISHED".equals(sheet.state) || "SUBMITTED".equals(row.get("grade_state")),
          "Submit the sheet before publication.");
      if ("SUBMITTED".equals(row.get("grade_state")))
        require(
            "PUBLISHED".equals(sheet.state)
                && Objects.equals(row.get("midterm"), entry.midterm)
                && Objects.equals(row.get("finals"), entry.finals),
            "Publish the submitted marks without further changes.");
      var result = new Marks(entry.midterm, entry.finals).result((int) row.get("mid_weight"));
      boolean publish = "PUBLISHED".equals(sheet.state);
      require(result != null || "DRAFT".equals(sheet.state), "Enter both marks to submit.");
      r.one(
          "select id from enrollments where id=? and status='APPROVED' for update",
          row.get("enrollment"));
      require(
          r.update(
                  """
                  update registrations set midterm=?,finals=?,result=?,encoded_by=?,encoded_at=case when grade_state='SUBMITTED' then encoded_at else current_timestamp end,
                  grade_state=?,published_at=case when ? then current_timestamp else null end,revision=revision+1
                  where id=? and revision=? and grade_state<>'PUBLISHED' and offering in (select id from offerings where faculty=?)
                  """,
                  entry.midterm,
                  entry.finals,
                  result,
                  p.getName(),
                  sheet.state,
                  publish,
                  entry.id,
                  entry.revision,
                  p.getName())
              == 1,
          "This grade has changed. Reload the sheet.");
      if (publish) {
        r.update(
            "update enrollments set status='COMPLETED' where id=? and not exists(select 1 from"
                + " registrations where enrollment=? and grade_state<>'PUBLISHED')",
            row.get("enrollment"),
            row.get("enrollment"));
        r.notifyUser(
            (String) row.get("student"),
            "Grade released for " + row.get("course") + ".",
            "grades",
            entry.id);
      }
      r.audit(
          p.getName(),
          "GRADE",
          "registrations",
          entry.id,
          sheet.state + " · " + row.get("course"),
          null);
    }
  }

  record Correction(
      @NotBlank String midterm,
      @NotBlank String finals,
      @NotBlank @Size(max = 600) String reason) {}

  @PostMapping("/api/faculty/corrections/{id}")
  @Transactional
  void request(Principal p, @PathVariable String id, @Valid @RequestBody Correction a) {
    var row =
        r.one(
            "select * from registrations where id=? and grade_state='PUBLISHED' and encoded_by=?"
                + " for update",
            id,
            p.getName());
    require(
        r.count("select count(*) from corrections where registration=? and decision='PENDING'", id)
            == 0,
        "A correction is already pending.");
    var result = new Marks(a.midterm, a.finals).result((int) row.get("mid_weight"));
    var key = id();
    r.update(
        "insert into"
            + " corrections(id,registration,revision,requested_by,old_midterm,old_finals,old_result,midterm,finals,result,reason)"
            + " values(?,?,?,?,?,?,?,?,?,?,?)",
        key,
        id,
        row.get("revision"),
        p.getName(),
        row.get("midterm"),
        row.get("finals"),
        row.get("result"),
        a.midterm,
        a.finals,
        result,
        a.reason);
    r.audit(p.getName(), "CORRECTION", "registrations", id, "Requested correction", a.reason);
    r.broadcast("ADMIN", "A grade correction needs review.", "corrections", key);
  }

  @GetMapping("/api/faculty/releases")
  Page releases(Principal p, @RequestParam Map<String, String> query) {
    return r.page(
        query,
        """
        select g.id,g.midterm,g.finals,g.result,g.published_at,g.encoded_at,a.name,a.university_id,
        o.course,e.section_id,e.academic_year,e.semester
        from registrations g join enrollments e on e.id=g.enrollment join accounts a on e.student=a.id
        join offerings o on o.id=g.offering where g.encoded_by=? and g.grade_state='PUBLISHED'
        """,
        "university_id,name,course,section_id",
        "published_at,name,course,academic_year",
        "academic_year,semester",
        p.getName());
  }

  static final String CHANGES =
      """
      select c.*,a.university_id,o.course,e.section_id,e.academic_year,e.semester from corrections c
      join registrations g on c.registration=g.id join enrollments e on e.id=g.enrollment
      join accounts a on e.student=a.id join offerings o on g.offering=o.id
      """;

  @GetMapping("/api/admin/corrections")
  Page changes(@RequestParam Map<String, String> query) {
    return r.page(
        query,
        CHANGES,
        "university_id,course,section_id",
        "created,course,decision",
        "decision,registration");
  }

  @GetMapping("/api/faculty/corrections")
  Page mine(Principal p, @RequestParam Map<String, String> query) {
    return r.page(
        query,
        CHANGES + " where c.requested_by=?",
        "university_id,course,section_id",
        "created,course,decision",
        "decision,registration",
        p.getName());
  }

  record Decision(boolean approve, @NotBlank @Size(max = 600) String reason) {}

  @PutMapping("/api/admin/corrections/{id}")
  @Transactional
  void review(Principal p, @PathVariable String id, @Valid @RequestBody Decision a) {
    var row = r.one("select * from corrections where id=? and decision='PENDING' for update", id);
    String key = (String) row.get("registration");
    String decision = a.approve ? "APPROVED" : "DECLINED";
    if (a.approve) {
      var record =
          r.one(
              "select student from enrollments e join registrations g on g.enrollment=e.id where"
                  + " g.id=?",
              key);
      r.one("select id from accounts where id=? for update", record.get("student"));
      require(
          r.update(
                  "update registrations set midterm=?,finals=?,result=?,revision=revision+1 where"
                      + " id=? and revision=?",
                  row.get("midterm"),
                  row.get("finals"),
                  row.get("result"),
                  key,
                  row.get("revision"))
              == 1,
          "This grade changed. Refresh the request.");
      r.notifyUser(
          (String) record.get("student"), "A published grade has been corrected.", "grades", key);
    }
    r.update(
        "update corrections set decision=?,reviewer=?,reviewed=current_timestamp,explanation=?"
            + " where id=?",
        decision,
        p.getName(),
        a.reason,
        id);
    r.notifyUser(
        (String) row.get("requested_by"), "Correction request · " + decision, "corrections", id);
    r.audit(p.getName(), "CORRECTION", "registrations", key, decision + " correction", a.reason);
  }
}
