package edu.brownford.scheduling;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.time.LocalDate;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@Transactional
@RequestMapping("/api")
class AcademicCalendar {
  private final Registry r;

  AcademicCalendar(Registry r) {
    this.r = r;
  }

  @GetMapping("/terms")
  List<Map<String, Object>> periods() {
    return r.rows(
        """
        select t.*,case when c.academic_year=t.academic_year and c.semester=t.semester then true else false end as selected,
        c.allow_review, (not t.closed and current_date between t.opens and t.closes) as accepting
        from terms t cross join calendar_settings c order by t.academic_year desc,t.semester
        """);
  }

  record Term(
      @Min(1900) @Max(2200) int academic_year,
      @Min(1) @Max(4) int semester,
      @NotNull LocalDate begins,
      @NotNull LocalDate finishes,
      @NotNull LocalDate opens,
      @NotNull LocalDate closes,
      @NotNull LocalDate grade_due,
      boolean closed,
      boolean selected,
      @Min(1) int minimum_units,
      @Max(99) int maximum_units) {}

  @RequestMapping(
      value = "/admin/terms",
      method = {RequestMethod.POST, RequestMethod.PUT})
  void save(Principal p, @Valid @RequestBody Term t, jakarta.servlet.http.HttpServletRequest req) {
    boolean edit = req.getMethod().equals("PUT");
    String key = t.academic_year + "-" + t.semester;
    require(!t.closed || !t.selected, "A closed term cannot be current.");
    require(
        !t.begins.isAfter(t.finishes)
            && !t.opens.isAfter(t.closes)
            && !t.closes.isAfter(t.finishes)
            && !t.grade_due.isBefore(t.begins)
            && t.minimum_units <= t.maximum_units,
        "Check the calendar dates and load limits.");
    if (edit) {
      var previous =
          r.one(
              "select * from terms where academic_year=? and semester=? for update",
              t.academic_year,
              t.semester);
      require(!(boolean) previous.get("closed"), "Closed periods are read only.");
      if (t.closed)
        require(
            r.count(
                    "select count(*) from enrollments where academic_year=? and semester=? and"
                        + " status in ('PENDING','APPROVED')",
                    t.academic_year,
                    t.semester)
                == 0,
            "Resolve requests and publish outstanding grades before closing.");
    }
    r.update(
        edit
            ? "update terms set"
                  + " begins=?,finishes=?,opens=?,closes=?,grade_due=?,closed=?,minimum_units=?,maximum_units=?"
                  + " where academic_year=? and semester=?"
            : "insert into"
                  + " terms(begins,finishes,opens,closes,grade_due,closed,minimum_units,maximum_units,academic_year,semester)"
                  + " values(?,?,?,?,?,?,?,?,?,?)",
        t.begins,
        t.finishes,
        t.opens,
        t.closes,
        t.grade_due,
        t.closed,
        t.minimum_units,
        t.maximum_units,
        t.academic_year,
        t.semester);
    if (t.selected)
      r.update(
          "update calendar_settings set academic_year=?,semester=?", t.academic_year, t.semester);
    else
      r.update(
          "update calendar_settings set academic_year=null,semester=null where academic_year=? and"
              + " semester=?",
          t.academic_year,
          t.semester);
    r.audit(
        p.getName(),
        "CALENDAR",
        "terms",
        key,
        (t.closed ? "Closed" : edit ? "Edited" : "Added")
            + " term · enrollment through "
            + t.closes
            + " · grading through "
            + t.grade_due,
        null);
  }

  record Policy(boolean allow_review, @NotBlank @Size(max = 600) String reason) {}

  @PutMapping("/admin/concurrency-policy")
  void policy(Principal p, @Valid @RequestBody Policy a) {
    r.update("update calendar_settings set allow_review=?", a.allow_review);
    r.audit(
        p.getName(),
        "POLICY",
        "calendar_settings",
        "1",
        "Allow concurrent study on review edges = " + a.allow_review,
        a.reason);
  }
}
