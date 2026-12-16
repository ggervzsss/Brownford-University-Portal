package edu.brownford.scheduling;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Transactional(readOnly = true)
class Workload {
  final Registry r;

  Workload(Registry r) {
    this.r = r;
  }

  @GetMapping("/faculty/workload")
  Map<String, Object> mine(Principal p, @RequestParam int year, @RequestParam int semester) {
    return load(p.getName(), year, semester, false);
  }

  @GetMapping("/admin/workload/{id}")
  Map<String, Object> load(
      @PathVariable String id, @RequestParam int year, @RequestParam int semester) {
    return load(id, year, semester, false);
  }

  @GetMapping("/student/schedule")
  Map<String, Object> schedule(Principal p, @RequestParam int year, @RequestParam int semester) {
    return load(p.getName(), year, semester, true);
  }

  private Map<String, Object> load(String id, int year, int semester, boolean student) {
    String scope =
        student
            ? """
            and o.id in (select g.offering from registrations g join enrollments e on g.enrollment=e.id where e.student=? and e.status in ('APPROVED','COMPLETED'))
            """
            : " and o.faculty=?";
    String from =
        """
        from offerings o join sections s on o.section_id=s.id join plan x on x.course=o.course and x.curriculum=s.curriculum
        left join accounts a on a.id=o.faculty where s.academic_year=? and s.semester=?
        """
            + scope;
    var courses =
        r.rows(
            """
            select o.id,o.course,o.section_id,x.title,x.units,a.name as instructor,
            (select count(*) from registrations g join enrollments e on g.enrollment=e.id where g.offering=o.id and e.status in ('APPROVED','COMPLETED')) as enrolled
            """
                + (student
                    ? ""
                    : """
                    ,(select count(*) from registrations g join enrollments e on g.enrollment=e.id where g.offering=o.id and e.status='APPROVED' and g.grade_state<>'PUBLISHED') as outstanding
                    """)
                + from
                + " order by o.course,o.section_id",
            year,
            semester,
            id);
    var slots =
        r.rows(
            "select * from timetable where offering_id in (select o.id "
                + from
                + ") order by weekday,starts",
            year,
            semester,
            id);
    int count =
        student
            ? 0
            : r.count(
                "select count(distinct e.student) from registrations g join enrollments e on"
                    + " g.enrollment=e.id where e.status in ('APPROVED','COMPLETED') and g.offering"
                    + " in (select o.id "
                    + from
                    + ")",
                year,
                semester,
                id);
    return Map.of("courses", courses, "slots", slots, "students", count);
  }

  @GetMapping("/faculty/classes/{id}")
  Page roster(Principal p, @PathVariable String id, @RequestParam Map<String, String> query) {
    r.one("select id from offerings where id=? and faculty=?", id, p.getName());
    return r.page(
        query,
        """
        select g.id,g.revision,g.midterm,g.finals,g.result,g.grade_state,g.mid_weight,g.encoded_at,g.published_at,
        case when g.encoded_by=o.faculty then true else false end as original_encoder,
        e.status,a.university_id,a.name,a.email,a.phone
        from registrations g join offerings o on o.id=g.offering join enrollments e on g.enrollment=e.id join accounts a on a.id=e.student
        where o.id=? and o.faculty=? and e.status in ('APPROVED','COMPLETED')
        """,
        "university_id,name,email",
        "name,university_id,email,grade_state,status",
        "grade_state,status",
        id,
        p.getName());
  }

  @GetMapping("/admin/summary")
  Map<String, Object> summary(@RequestParam int year, @RequestParam int semester) {
    var summary =
        r.one(
            """
            select (select count(*) from accounts where kind='STUDENT') as students,
            (select count(*) from accounts where kind='STUDENT' and active) as active_students,
            (select count(*) from accounts where kind='FACULTY' and active) as faculty,
            (select count(*) from programs where status='ACTIVE') as programs,
            (select count(*) from courses where status='ACTIVE') as courses,
            (select count(*) from corrections where decision='PENDING') as corrections
            """);
    summary.put(
        "sections",
        r.count(
            "select count(*) from sections where active and academic_year=? and semester=?",
            year,
            semester));
    summary.put(
        "pending",
        r.count(
            "select count(*) from enrollments where status='PENDING' and academic_year=? and"
                + " semester=?",
            year,
            semester));
    summary.put(
        "enrolled",
        r.count(
            "select count(distinct student) from enrollments where status in"
                + " ('APPROVED','COMPLETED') and academic_year=? and semester=?",
            year,
            semester));
    summary.put(
        "unassigned",
        r.count(
            """
            select count(*) from sections s join plan p on p.curriculum=s.curriculum and p.level_no=s.level_no and s.semester=p.semester
            where s.active and s.academic_year=? and s.semester=? and not exists(select 1 from offerings o join accounts a on a.id=o.faculty where o.course=p.course and o.section_id=s.id and a.active)
            """,
            year,
            semester));
    summary.put(
        "conflicts",
        r.count(
            """
            select count(*) from timetable t join sections a on a.id=t.section_id
            join timetable x on x.weekday=t.weekday and x.starts<t.ends and x.ends>t.starts and x.slot_id<t.slot_id
            join sections b on b.id=x.section_id and b.academic_year=a.academic_year and b.semester=a.semester
            where a.academic_year=? and a.semester=? and (x.section_id=t.section_id or x.faculty=t.faculty or lower(x.room)=lower(t.room))
            """,
            year,
            semester));
    return summary;
  }
}
