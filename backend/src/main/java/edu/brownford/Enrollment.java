package edu.brownford;

import static edu.brownford.Registry.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Transactional
class Enrollment {
  private final Registry r;

  Enrollment(Registry r) {
    this.r = r;
  }

  record Request(@NotBlank String section, @NotEmpty List<@NotBlank String> offerings) {}

  @PostMapping("/student/enrollments")
  void apply(Principal p, @Valid @RequestBody Request form) {
    r.lock();
    submit(p.getName(), form);
    for (var admin : r.rows("select id from accounts where kind='ADMIN' and active=true"))
      r.notifyUser(
          (String) admin.get("id"),
          "Enrollment request from " + p.getName() + " for " + form.section(),
          "enrollments");
  }

  record Batch(
      @NotEmpty @Size(max = 100) List<@NotBlank String> students,
      @Valid @NotNull Request request) {}

  @PostMapping("/admin/batch")
  void batch(Principal p, @Valid @RequestBody Batch batch) {
    r.lock();
    for (String student : batch.students()) {
      String enrollment = submit(student, batch.request());
      decide(p, enrollment, "APPROVED");
    }
  }

  private String submit(String student, Request form) {
    var section =
        r.one(
            """
            select s.* from sections s join curricula c on s.curriculum=c.id
            join accounts a on a.program=c.program where a.id=? and a.active=true and s.id=? and s.active=true
            """,
            student,
            form.section());
    var previous =
        r.rows(
            """
            select e.status,s.level_no,s.semester,s.academic_year from enrollments e join sections s on e.section_id=s.id
            where e.student=? and e.status<>'DECLINED' order by s.level_no desc,s.semester desc
            """,
            student);
    int term = term(section);
    if (previous.isEmpty()) require(term == 1, "Start with the first semester of year one.");
    else {
      var latest = previous.getFirst();
      require(
          latest.get("status").equals("COMPLETED"),
          "Wait for approval and all final grades before enrolling again.");
      require(
          term == term(latest) + 1
              && (int) section.get("academic_year")
                  >= (int) latest.get("academic_year") + (term % 2),
          "Choose the next semester in your program.");
    }
    capacity(form.section());
    var selected = new HashSet<>(form.offerings());
    require(selected.size() == form.offerings().size(), "Select each class once.");
    var courses = new ArrayList<Map<String, Object>>();
    for (String offering : selected)
      courses.add(
          r.one(
              "select c.* from offerings o join courses c on c.id=o.course where o.id=? and"
                  + " o.section_id=?",
              offering,
              form.section()));
    for (var c : courses) {
      if (c.get("prerequisite") != null) {
        var prior =
            r.rows(
                """
                select g.result from registrations g join enrollments e on g.enrollment=e.id
                join offerings o on g.offering=o.id where e.student=? and e.status='COMPLETED' and o.course=?
                """,
                student,
                c.get("prerequisite"));
        require(
            prior.stream().anyMatch(g -> Grading.passed((String) g.get("result"))),
            "Pass " + c.get("prerequisite") + " before taking " + c.get("id") + ".");
      }
      require(
          c.get("corequisite") == null
              || courses.stream().anyMatch(other -> other.get("id").equals(c.get("corequisite"))),
          "Also select " + c.get("corequisite") + ".");
    }
    String enrollment = id();
    r.update(
        "insert into enrollments(id,student,section_id,status) values(?,?,?,'PENDING')",
        enrollment,
        student,
        form.section());
    for (String offering : selected)
      r.update(
          "insert into registrations(id,enrollment,offering) values(?,?,?)",
          id(),
          enrollment,
          offering);
    r.event(student, "Requested enrollment in " + form.section());
    return enrollment;
  }

  private int term(Map<String, Object> row) {
    return ((int) row.get("level_no") - 1) * 2 + (int) row.get("semester");
  }

  private void capacity(String section) {
    require(
        r.count(
                "select count(*) from enrollments where section_id=? and status='APPROVED'",
                section)
            < (int)
                r.one("select capacity from sections where id=? and active=true", section)
                    .get("capacity"),
        "Section is full.");
  }

  @PutMapping("/admin/enrollments/{id}/{status}")
  void decide(Principal p, @PathVariable String id, @PathVariable String status) {
    require(Set.of("APPROVED", "DECLINED").contains(status), "Choose approve or decline.");
    r.lock();
    var request = r.one("select * from enrollments where id=? and status='PENDING'", id);
    String section = (String) request.get("section_id"), student = (String) request.get("student");
    if (status.equals("APPROVED")) {
      capacity(section);
      for (var instructor :
          r.rows(
              "select distinct faculty from registrations g join offerings o on g.offering=o.id"
                  + " where g.enrollment=?",
              id))
        r.notifyUser((String) instructor.get("faculty"), student + " joined " + section, "classes");
    }
    r.update("update enrollments set status=? where id=?", status, id);
    r.notifyUser(
        student,
        "Your enrollment in " + section + " was " + status.toLowerCase(Locale.ROOT) + ".",
        "enrollment");
    r.event(p.getName(), status + " enrollment for " + student + " in " + section);
  }
}
