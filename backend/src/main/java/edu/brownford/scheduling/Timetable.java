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
class Timetable {
  final Registry r;

  Timetable(Registry r) {
    this.r = r;
  }

  static final String TIME = "([01][0-9]|2[0-3]):[0-5][0-9]";

  record Slot(
      @Min(1) @Max(7) int weekday,
      @NotBlank @Pattern(regexp = TIME) String starts,
      @NotBlank @Pattern(regexp = TIME) String ends,
      @NotBlank @Size(max = 60) String room) {}

  record Assignment(
      @NotBlank String section_id,
      @NotBlank String course,
      String faculty,
      @NotEmpty @Size(max = 28) List<@Valid @NotNull Slot> slots) {}

  @PutMapping("/offerings")
  void save(Principal p, @Valid @RequestBody Assignment a) {
    var section =
        r.one("select * from sections where id=? and not archived for update", a.section_id);
    r.one(
        "select * from terms where academic_year=? and semester=? and not closed for update",
        section.get("academic_year"),
        section.get("semester"));
    require(
        r.count(
                "select count(*) from plan where curriculum=? and level_no=? and semester=? and"
                    + " course=?",
                section.get("curriculum"),
                section.get("level_no"),
                section.get("semester"),
                a.course)
            == 1,
        "Select a course in this section’s plan.");
    if (a.faculty != null)
      r.one(
          "select id from accounts where id=? and kind='FACULTY' and active for update", a.faculty);
    var prior =
        r.rows(
            "select * from offerings where section_id=? and course=? for update",
            a.section_id,
            a.course);
    boolean edit = !prior.isEmpty();
    String offering = edit ? (String) prior.getFirst().get("id") : id();
    String previous = edit ? (String) prior.getFirst().get("faculty") : null;
    for (var slot : a.slots)
      require(slot.starts.compareTo(slot.ends) < 0, "The end time must follow the start.");
    var first = a.slots.getFirst();
    r.persist(
        "offerings",
        offering,
        edit,
        "section_id,course,faculty,weekday,starts,ends,room",
        a.section_id,
        a.course,
        a.faculty,
        first.weekday,
        first.starts,
        first.ends,
        first.room.strip());
    r.update("delete from meetings where offering=?", offering);
    for (var slot : a.slots.subList(1, a.slots.size()))
      r.update(
          "insert into meetings values(?,?,?,?,?,?)",
          id(),
          offering,
          slot.weekday,
          slot.starts,
          slot.ends,
          slot.room.strip());
    var clashes =
        r.rows(
            """
            select other.course,other.section_id,other.room from timetable t join sections a on a.id=t.section_id
            join timetable other on other.weekday=t.weekday and other.starts<t.ends and other.ends>t.starts
            join sections b on b.id=other.section_id and b.academic_year=a.academic_year and b.semester=a.semester
            where t.offering_id=? and (other.slot_id<>t.slot_id or other.offering_id<>t.offering_id)
            and (other.section_id=t.section_id or other.faculty=t.faculty or lower(other.room)=lower(t.room) or exists (
             select 1 from registrations x join enrollments e on e.id=x.enrollment join enrollments f on f.student=e.student
             join registrations y on y.enrollment=f.id where x.offering=t.offering_id and y.offering=other.offering_id
             and e.status in ('APPROVED','COMPLETED') and f.status in ('APPROVED','COMPLETED')))
            """,
            offering);
    require(clashes.isEmpty(), "Schedule conflict with " + clashes.stream().limit(2).toList());
    String label = a.course + " in " + a.section_id;
    if (!Objects.equals(a.faculty, previous)) {
      r.notifyUser(previous, "You are no longer assigned to " + label + ".", "workload", offering);
      // A successor starts fresh on unpublished work only.
      r.update(
          "update registrations set"
              + " midterm=null,finals=null,result=null,grade_state='DRAFT',encoded_by=null,encoded_at=null,revision=revision+1"
              + " where offering=? and grade_state<>'PUBLISHED'",
          offering);
    }
    r.notifyUser(a.faculty, "Schedule updated for " + label + ".", "schedule", offering);
    for (var student :
        r.rows(
            "select student from enrollments e join registrations g on g.enrollment=e.id where"
                + " g.offering=? and e.status in ('APPROVED','PENDING')",
            offering))
      r.notifyUser(
          (String) student.get("student"),
          "Schedule changed for " + label + ".",
          "schedule",
          offering);
    r.audit(
        p.getName(),
        "SCHEDULE",
        "offerings",
        offering,
        label + " · " + previous + " → " + a.faculty + " · " + a.slots.size() + " meetings",
        null);
  }

  @DeleteMapping("/offerings/{id}")
  void remove(Principal p, @PathVariable String id) {
    var o = r.one("select * from offerings where id=? for update", id);
    require(
        r.count("select count(*) from registrations where offering=?", id) == 0,
        "This class has registrations. Change its instructor instead.");
    r.one(
        "select t.* from terms t join sections s on s.academic_year=t.academic_year and"
            + " s.semester=t.semester where s.id=? and not t.closed",
        o.get("section_id"));
    r.update("delete from meetings where offering=?", id);
    r.update("delete from offerings where id=?", id);
    r.notifyUser(
        (String) o.get("faculty"),
        "Class removed · " + o.get("course") + " in " + o.get("section_id"),
        "workload");
    r.audit(p.getName(), "SCHEDULE", "offerings", id, "Removed class", null);
  }
}
