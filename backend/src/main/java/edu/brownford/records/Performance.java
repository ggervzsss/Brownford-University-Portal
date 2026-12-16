package edu.brownford.records;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import jakarta.validation.constraints.*;
import java.math.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;

@Service
public class Performance {
  final Registry r;
  final BigDecimal president, dean, good;

  public Performance(
      Registry r,
      @Value("${portal.president:1.50}") BigDecimal president,
      @Value("${portal.dean:1.75}") BigDecimal dean,
      @Value("${portal.good:3.00}") BigDecimal good) {
    this.r = r;
    this.president = president;
    this.dean = dean;
    this.good = good;
  }

  public static boolean passed(String result) {
    return result != null
        && result.matches("[0-9]+(\\.[0-9]+)?")
        && new BigDecimal(result).compareTo(BigDecimal.valueOf(3)) <= 0;
  }

  public record Metrics(
      BigDecimal gpa,
      BigDecimal unweighted,
      int attempted,
      int earned,
      int failed,
      String standing) {}

  public record Transcript(
      List<Map<String, Object>> history,
      List<Map<String, Object>> credits,
      Map<String, Metrics> periods,
      Metrics cumulative,
      int remaining,
      int target,
      int progress,
      boolean eligible,
      Set<String> completed,
      String next) {}

  public String standing(BigDecimal gpa) {
    if (gpa == null) return "Awaiting grades";
    if (gpa.compareTo(president) <= 0) return "President's Lister";
    if (gpa.compareTo(dean) <= 0) return "Dean's Lister";
    return gpa.compareTo(good) <= 0 ? "Good Standing" : "Probation";
  }

  private BigDecimal mean(BigDecimal sum, int count) {
    return count == 0 ? null : sum.divide(BigDecimal.valueOf(count), 3, RoundingMode.HALF_UP);
  }

  Metrics metrics(List<Map<String, Object>> attempts, List<Map<String, Object>> credits) {
    BigDecimal weighted = BigDecimal.ZERO, total = BigDecimal.ZERO;
    int units = 0, numeric = 0, attempted = 0, earned = 0, failed = 0;
    Set<Object> seen = new HashSet<>();
    for (var a : attempts) {
      String result = (String) a.get("result");
      int load = (int) a.get("units");
      attempted += load;
      if (result == null || Set.of("DRP", "INC").contains(result)) continue;
      var value = new BigDecimal(result);
      numeric++;
      units += load;
      weighted = weighted.add(value.multiply(BigDecimal.valueOf(load)));
      total = total.add(value);
      if (passed(result)) {
        if (seen.add(a.get("course"))) earned += load;
      } else failed += load;
    }
    for (var credit : credits)
      if (seen.add(credit.get("course"))) earned += (int) credit.get("units");
    var gpa = mean(weighted, units);
    return new Metrics(gpa, mean(total, numeric), attempted, earned, failed, standing(gpa));
  }

  public static final String HISTORY =
      """
      select g.id,g.enrollment,g.offering,g.title,g.units,g.midterm,g.finals,g.result,g.mid_weight,g.published_at,
      e.academic_year,e.semester,e.section_id,e.curriculum,o.course,a.name as instructor
      from registrations g join enrollments e on e.id=g.enrollment join offerings o on o.id=g.offering
      left join accounts a on a.id=coalesce(g.encoded_by,g.instructor)
      where e.student=? and e.status in ('COMPLETED','APPROVED') and g.grade_state='PUBLISHED'
      order by e.academic_year desc,e.semester desc,o.course
      """;

  public Transcript transcript(String student) {
    var history = r.rows(HISTORY, student);
    var credits =
        r.rows(
            "select course,units,title,created from credits where student=? order by course",
            student);
    var program =
        r.one(
            "select a.curriculum,c.target_units from accounts a left join curricula c on"
                + " c.id=a.curriculum where a.id=? and a.kind='STUDENT'",
            student);
    var plan =
        r.rows(
            "select course,level_no,semester,units,mandatory from plan where curriculum=? order by"
                + " level_no,semester",
            program.get("curriculum"));
    Map<String, List<Map<String, Object>>> terms = new LinkedHashMap<>();
    Set<String> complete = new HashSet<>();
    for (var a : history) {
      terms
          .computeIfAbsent(
              a.get("academic_year") + "-" + a.get("semester"), key -> new ArrayList<>())
          .add(a);
      if (passed((String) a.get("result"))) complete.add((String) a.get("course"));
    }
    credits.forEach(c -> complete.add((String) c.get("course")));
    Map<String, Metrics> periods = new LinkedHashMap<>();
    terms.forEach((key, items) -> periods.put(key, metrics(items, List.of())));
    int mandatory = 0, missing = 0, applied = 0;
    String next = null;
    for (var item : plan) {
      int units = (int) item.get("units");
      boolean done = complete.contains(item.get("course"));
      if (done) applied += units;
      if ((boolean) item.get("mandatory")) {
        mandatory += units;
        if (!done) {
          missing += units;
          if (next == null) next = item.get("level_no") + "-" + item.get("semester");
        }
      }
    }
    int target =
        Math.max(mandatory, Objects.requireNonNullElse((Integer) program.get("target_units"), 0));
    int remaining = Math.max(missing, target - applied);
    return new Transcript(
        history,
        credits,
        periods,
        metrics(history, credits),
        remaining,
        target,
        target == 0 ? 0 : (target - remaining) * 100 / target,
        target > 0
            && remaining == 0
            && r.count(
                    "select count(*) from enrollments where student=? and status in"
                        + " ('PENDING','APPROVED')",
                    student)
                == 0,
        complete,
        next);
  }
}
