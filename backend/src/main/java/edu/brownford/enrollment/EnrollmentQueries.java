package edu.brownford.enrollment;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import edu.brownford.records.Performance;
import edu.brownford.scheduling.Sections;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Transactional(readOnly = true)
class EnrollmentQueries {
  final Registry r;
  final Performance performance;

  EnrollmentQueries(Registry r, Performance performance) {
    this.r = r;
    this.performance = performance;
  }

  static final String ENROLLMENTS =
      """
      select e.id,e.student,e.status,e.created,e.section_id,e.reason,e.curriculum,e.academic_year,e.semester,
      a.name as student_name,a.university_id,c.program,s.level_no from enrollments e join sections s on e.section_id=s.id
      join accounts a on e.student=a.id join curricula c on c.id=e.curriculum
      """;

  private Page history(Map<String, String> query, String sql, Object... args) {
    return r.page(
        query,
        sql,
        "student_name,university_id,section_id,program",
        "created,student_name,section_id,status,semester,academic_year,program",
        "section_id,academic_year,semester,program,status,student,level_no",
        args);
  }

  @GetMapping("/admin/enrollments")
  Page list(@RequestParam Map<String, String> query) {
    return history(query, ENROLLMENTS);
  }

  @GetMapping("/student/enrollments")
  Page mine(Principal p, @RequestParam Map<String, String> query) {
    return history(query, ENROLLMENTS + " where e.student=?", p.getName());
  }

  @GetMapping("/admin/enrollments/{id}")
  Map<String, Object> review(@PathVariable String id) {
    var row =
        r.one(
            "select e.*,a.name as student_name,a.university_id from enrollments e join accounts a"
                + " on a.id=e.student where e.id=?",
            id);
    return Map.of(
        "request",
        row,
        "records",
        performance.transcript((String) row.get("student")),
        "options",
        options((String) row.get("section_id")),
        "selected",
        r.rows("select offering from registrations where enrollment=?", id));
  }

  @GetMapping("/student/sections")
  Page available(Principal p, @RequestParam Map<String, String> query) {
    return r.page(
        query,
        Sections.LIST
            + " where s.active and not t.closed and s.curriculum=(select curriculum from accounts"
            + " where id=?)",
        "id,curriculum",
        "academic_year,id,semester,level_no",
        "semester,academic_year,level_no",
        p.getName());
  }

  @GetMapping("/student/options/{section}")
  Map<String, Object> options(Principal p, @PathVariable String section) {
    r.one(
        "select s.id from sections s join accounts a on a.curriculum=s.curriculum where a.id=? and"
            + " s.id=? and s.active",
        p.getName(),
        section);
    return options(section);
  }

  @GetMapping("/admin/options/{section}")
  Map<String, Object> options(@PathVariable String section) {
    return Map.of(
        "courses",
        r.rows(Eligibility.OPTIONS, section),
        "rules",
        r.rows(Eligibility.RULES, section),
        "slots",
        r.rows("select * from timetable where section_id=? order by weekday,starts", section));
  }
}
