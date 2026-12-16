package edu.brownford.enrollment;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Service
@Transactional
class EnrollmentService {
  final Registry r;
  final Eligibility eligibility;

  EnrollmentService(Registry r, Eligibility eligibility) {
    this.r = r;
    this.eligibility = eligibility;
  }

  record Request(
      @NotBlank String section,
      @NotEmpty @Size(max = 60) List<@NotBlank String> offerings,
      @Size(max = 600) String override_reason) {}

  String submit(String actor, String student, Request a, boolean approve, String edit) {
    String key = edit == null ? id() : edit;
    if (edit != null)
      r.one(
          "select id from enrollments where id=? and student=? and status='PENDING' for update",
          edit,
          student);
    var result = eligibility.validate(student, a.section, a.offerings, key, a.override_reason);
    var section = result.section();
    if (edit != null) r.update("delete from registrations where enrollment=?", key);
    r.persist(
        "enrollments",
        key,
        edit != null,
        "student,section_id,status,requested_by,override_reason,curriculum,academic_year,semester",
        student,
        a.section,
        "PENDING",
        actor,
        a.override_reason,
        section.get("curriculum"),
        section.get("academic_year"),
        section.get("semester"));
    for (var c : result.selected())
      r.update(
          "insert into registrations(id,enrollment,offering,title,units,instructor)"
              + " values(?,?,?,?,?,?)",
          id(),
          key,
          c.get("offering"),
          c.get("title"),
          c.get("units"),
          c.get("faculty"));
    r.audit(
        actor,
        "ENROLLMENT",
        "enrollments",
        key,
        (edit == null ? "Requested " : "Edited ") + a.section + " for " + student,
        a.override_reason);
    if (approve) decide(actor, key, "APPROVED", null);
    else {
      r.broadcast("ADMIN", "Enrollment request for " + a.section + ".", "enrollments", key);
      r.notifyUser(student, "Enrollment in " + a.section + " awaits review.", "enrollment", key);
    }
    return key;
  }

  void decide(String actor, String key, String status, String reason) {
    require(
        Set.of("APPROVED", "DECLINED", "CANCELLED", "WITHDRAWN").contains(status),
        "Choose a valid action.");
    boolean approval = "APPROVED".equals(status), withdraw = "WITHDRAWN".equals(status);
    require(approval || reason != null && !reason.isBlank(), "A reason is required.");
    var row = r.one("select * from enrollments where id=? for update", key);
    require(
        (withdraw ? "APPROVED" : "PENDING").equals(row.get("status")),
        "The enrollment status has changed.");
    String section = (String) row.get("section_id"), student = (String) row.get("student");
    if (approval) {
      var list =
          r.rows("select offering from registrations where enrollment=?", key).stream()
              .map(x -> (String) x.get("offering"))
              .toList();
      var checked =
          eligibility.validate(student, section, list, key, (String) row.get("override_reason"));
      for (var course : checked.selected()) {
        r.update(
            "update registrations set instructor=? where enrollment=? and offering=?",
            course.get("faculty"),
            key,
            course.get("offering"));
        r.notifyUser(
            (String) course.get("faculty"),
            "New registration in " + section + " · " + course.get("course"),
            "classes",
            (String) course.get("offering"));
      }
      r.update(
          "update accounts set level_no=?,semester=? where id=?",
          checked.section().get("level_no"),
          checked.section().get("semester"),
          student);
    }
    if (withdraw)
      require(
          r.count(
                  "select count(*) from registrations where enrollment=? and (grade_state<>'DRAFT'"
                      + " or midterm is not null)",
                  key)
              == 0,
          "Grades exist. Resolve the record through grading.");
    r.update(
        "update enrollments set status=?,reason=?,decided_by=?,decided_at=current_timestamp where"
            + " id=?",
        status,
        reason,
        actor,
        key);
    r.notifyUser(
        student,
        "Enrollment in "
            + section
            + " · "
            + status
            + (reason == null ? "" : " · " + reason.substring(0, Math.min(185, reason.length()))),
        "enrollment",
        key);
    r.audit(
        actor,
        "ENROLLMENT",
        "enrollments",
        key,
        status + " · " + section + " · " + student,
        reason);
  }
}
