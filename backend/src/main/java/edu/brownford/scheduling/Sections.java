package edu.brownford.scheduling;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@Transactional
@RequestMapping("/api/admin/catalog")
public class Sections {
  private final Registry r;

  Sections(Registry r) {
    this.r = r;
  }

  public static final String LIST =
      """
      select s.*,c.program,t.closed,(not t.closed and current_date between t.opens and t.closes) as accepting,
      (select count(*) from enrollments e where e.section_id=s.id and e.status in ('APPROVED','COMPLETED')) as occupied,
      (select count(*) from plan p where p.curriculum=s.curriculum and p.level_no=s.level_no and p.semester=s.semester) as planned,
      (select count(*) from offerings o join accounts a on a.id=o.faculty and a.active where o.section_id=s.id) as assigned
      from sections s join curricula c on c.id=s.curriculum join terms t on s.academic_year=t.academic_year and s.semester=t.semester
      """;

  @GetMapping("/sections")
  Page sections(@RequestParam Map<String, String> query) {
    return r.page(
        query,
        LIST,
        "id,curriculum,program",
        "id,program,academic_year,semester,capacity,occupied,level_no",
        "program,curriculum,academic_year,semester,active,level_no,archived");
  }

  record Section(
      @NotBlank @Pattern(regexp = "[A-Z0-9._-]{1,36}") String id,
      @NotBlank String curriculum,
      @Min(1) @Max(8) int level_no,
      @Min(1) @Max(4) int semester,
      int academic_year,
      @Min(1) @Max(1000) int capacity,
      boolean active,
      boolean archived) {}

  @RequestMapping(
      value = "/sections",
      method = {RequestMethod.POST, RequestMethod.PUT})
  void save(
      Principal p, @Valid @RequestBody Section a, jakarta.servlet.http.HttpServletRequest req) {
    boolean edit = req.getMethod().equals("PUT");
    if (edit) {
      var old = r.one("select * from sections where id=? for update", a.id);
      require(
          old.get("curriculum").equals(a.curriculum)
              && (int) old.get("level_no") == a.level_no
              && (int) old.get("semester") == a.semester
              && (int) old.get("academic_year") == a.academic_year,
          "Create a new section to change its curriculum or period.");
      require(
          r.count(
                  "select count(*) from enrollments where section_id=? and status in"
                      + " ('APPROVED','COMPLETED')",
                  a.id)
              <= a.capacity,
          "Capacity is below current enrollment.");
      if (a.archived)
        require(
            r.count(
                    "select count(*) from enrollments where section_id=? and status in"
                        + " ('PENDING','APPROVED')",
                    a.id)
                == 0,
            "Resolve active registrations before archiving.");
    }
    if (!edit || a.active && !a.archived) {
      require(
          r.count(
                  "select count(*) from terms where academic_year=? and semester=? and not closed",
                  a.academic_year,
                  a.semester)
              == 1,
          "Select an open academic period.");
      require(
          r.count(
                  """
                  select count(*) from plan p join curricula c on c.id=p.curriculum join programs g on g.id=c.program
                  where p.curriculum=? and c.status<>'DRAFT' and g.status='ACTIVE' and c.effective<=? and p.level_no=? and p.semester=?
                  """,
                  a.curriculum,
                  a.academic_year,
                  a.level_no,
                  a.semester)
              > 0,
          "This published curriculum has no courses in that period.");
    }
    r.persist(
        "sections",
        a.id,
        edit,
        "curriculum,level_no,semester,academic_year,capacity,active,archived",
        a.curriculum,
        a.level_no,
        a.semester,
        a.academic_year,
        a.capacity,
        a.active && !a.archived,
        a.archived);
    r.audit(
        p.getName(),
        "SECTION",
        "sections",
        a.id,
        (a.archived ? "Archived" : edit ? "Edited" : "Added")
            + " section · "
            + a.capacity
            + " seats",
        null);
  }

  @GetMapping("/sections/{id}")
  Map<String, Object> section(@PathVariable String id) {
    return Map.of(
        "section",
        r.one(LIST + " where s.id=?", id),
        "classes",
        r.rows(
            """
            select p.*,o.id as offering,o.faculty,a.name as instructor,a.active as staffed from sections s
            join plan p on p.curriculum=s.curriculum and s.level_no=p.level_no and s.semester=p.semester
            left join offerings o on o.section_id=s.id and o.course=p.course left join accounts a on o.faculty=a.id where s.id=? order by p.course
            """,
            id),
        "slots",
        r.rows("select * from timetable where section_id=? order by weekday,starts", id));
  }
}
