package edu.brownford.enrollment;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import edu.brownford.records.Performance;
import jakarta.validation.constraints.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;

@Service
class Eligibility {
  final Registry r;
  final Performance performance;

  Eligibility(Registry r, Performance performance) {
    this.r = r;
    this.performance = performance;
  }

  static final String OPTIONS =
      """
      select p.course,p.title,p.units,p.mandatory,o.id as offering,o.faculty,a.name as instructor,a.active as staffed
      from sections s join plan p on p.curriculum=s.curriculum and p.level_no=s.level_no and p.semester=s.semester
      left join offerings o on o.section_id=s.id and o.course=p.course left join accounts a on a.id=o.faculty
      where s.id=? order by p.course
      """;
  static final String RULES =
      """
      select p.course,d.needed,d.kind,c.allow_review from plan_rules d join plan p on p.id=d.assignment
      join sections s on s.curriculum=p.curriculum and s.level_no=p.level_no and s.semester=p.semester
      cross join calendar_settings c where s.id=?
      """;

  record Decision(Map<String, Object> section, List<Map<String, Object>> selected) {}

  Decision validate(
      String student,
      String section,
      List<String> offerings,
      String exclude,
      String overrideReason) {
    boolean exception = overrideReason != null && !overrideReason.isBlank();
    var a = r.one("select * from accounts where id=? for update", student);
    require(
        "STUDENT".equals(a.get("kind")) && (boolean) a.get("active"),
        "An active student account is required.");
    var s = r.one("select * from sections where id=? for update", section);
    require(
        (boolean) s.get("active") && s.get("curriculum").equals(a.get("curriculum")),
        "Choose an active section for the assigned curriculum.");
    require(
        r.count(
                "select count(*) from curricula c join programs g on c.program=g.id where c.id=?"
                    + " and g.id=? and g.status='ACTIVE' and c.status<>'DRAFT'",
                s.get("curriculum"),
                a.get("program"))
            == 1,
        "Check the program and curriculum status.");
    int year = (int) s.get("academic_year"), term = (int) s.get("semester");
    require(
        a.get("admission") == null || year >= (int) a.get("admission"),
        "The term precedes admission.");
    var calendar =
        r.one(
            "select *, (not closed and current_date between opens and closes) as accepting from"
                + " terms where academic_year=? and semester=?",
            year,
            term);
    require((boolean) calendar.get("accepting"), "Enrollment is closed for this academic period.");
    require(
        r.count(
                "select count(*) from enrollments where section_id=? and status in"
                    + " ('APPROVED','COMPLETED')",
                section)
            < (int) s.get("capacity"),
        "Section is full.");
    var record = performance.transcript(student);
    require(
        exception || record.next() == null || record.next().equals(s.get("level_no") + "-" + term),
        "Complete the earlier required courses or request a registrar exception.");
    var active =
        r.rows(
            """
            select e.status,e.section_id,e.academic_year,e.semester,g.units,o.course,g.offering from enrollments e
            join registrations g on e.id=g.enrollment join offerings o on g.offering=o.id
            where e.student=? and e.id<>? and e.status in ('PENDING','APPROVED','COMPLETED')
            """,
            student,
            exclude);
    int load = 0;
    Set<String> current = new HashSet<>();
    for (var row : active) {
      int period = (int) row.get("academic_year") * 10 + (int) row.get("semester");
      require(period <= year * 10 + term, "This request predates a later enrollment.");
      if (period == year * 10 + term) {
        require(!section.equals(row.get("section_id")), "Already registered in this section.");
        current.add((String) row.get("course"));
        load += (int) row.get("units");
      } else
        require(
            "COMPLETED".equals(row.get("status")),
            "Resolve outstanding requests and grades first.");
    }
    Set<String> selected = new HashSet<>();
    List<Map<String, Object>> classes = new ArrayList<>();
    for (var row : r.rows(OPTIONS, section)) {
      String course = (String) row.get("course");
      if (row.get("offering") != null && offerings.contains(row.get("offering"))) {
        require(Boolean.TRUE.equals(row.get("staffed")), course + " needs an active instructor.");
        require(
            !record.completed().contains(course) && !current.contains(course),
            course + " has already been credited or selected.");
        selected.add(course);
        classes.add(row);
        load += (int) row.get("units");
      } else if ((boolean) row.get("mandatory") && !exception)
        require(
            record.completed().contains(course) || current.contains(course),
            "Required course missing · " + course);
    }
    require(
        !classes.isEmpty() && classes.size() == offerings.size(),
        "Select distinct classes in this section.");
    require(
        exception
            || load >= (int) calendar.get("minimum_units")
                && load <= (int) calendar.get("maximum_units"),
        "The selection is outside the permitted unit load.");
    for (var rule : r.rows(RULES, section)) {
      if (!selected.contains(rule.get("course")) || record.completed().contains(rule.get("needed")))
        continue;
      boolean simultaneous =
          switch ((String) rule.get("kind")) {
            case "COREQUISITE", "CONCURRENT" -> true;
            case "REVIEW" -> (boolean) rule.get("allow_review");
            default -> false;
          };
      require(
          exception || simultaneous && selected.contains(rule.get("needed")),
          rule.get("course")
              + " requires "
              + rule.get("needed")
              + (simultaneous ? " in this load or previously passed." : " to be passed first."));
    }
    var bindings = new ArrayList<Object>(offerings);
    bindings.addAll(List.of(student, exclude, year, term));
    require(
        r.count(
                """
                select count(*) from timetable t join timetable x on t.weekday=x.weekday and x.starts<t.ends and x.ends>t.starts
                join registrations g on g.offering=x.offering_id join enrollments e on g.enrollment=e.id
                where t.offering_id in (%s) and e.student=? and e.id<>? and e.academic_year=? and e.semester=?
                and e.status in ('PENDING','APPROVED','COMPLETED')
                """
                    .formatted(String.join(",", Collections.nCopies(offerings.size(), "?"))),
                bindings.toArray())
            == 0,
        "A selected meeting overlaps another class.");
    return new Decision(s, classes);
  }
}
