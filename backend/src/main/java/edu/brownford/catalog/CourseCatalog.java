package edu.brownford.catalog;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/catalog")
@Transactional
class CourseCatalog {
  private final Registry r;

  CourseCatalog(Registry r) {
    this.r = r;
  }

  record Program(
      @NotBlank @Pattern(regexp = "[A-Z0-9._-]{1,24}") String id,
      @NotBlank @Size(max = 140) String name,
      @Min(1) @Max(8) int duration,
      @Min(1) @Max(999) int required_units,
      @NotNull @Pattern(regexp = "ACTIVE|INACTIVE|ARCHIVED") String status) {}

  @GetMapping("/programs")
  Page programs(@RequestParam Map<String, String> query) {
    return r.page(
        query,
        "select p.*,(select count(*) from curricula c where c.program=p.id) as versions from"
            + " programs p",
        "id,name",
        "id,name,duration,status,required_units",
        "status");
  }

  @RequestMapping(
      value = "/programs",
      method = {RequestMethod.POST, RequestMethod.PUT})
  void program(
      Principal p, @Valid @RequestBody Program a, jakarta.servlet.http.HttpServletRequest req) {
    boolean edit = req.getMethod().equals("PUT");
    if (edit) {
      r.one("select id from programs where id=? for update", a.id);
      if (!"ACTIVE".equals(a.status))
        require(
            r.count("select count(*) from accounts where program=? and active", a.id) == 0,
            "Transfer or deactivate current students first.");
      require(
          r.count(
                  "select count(*) from plan x join curricula c on c.id=x.curriculum where"
                      + " c.program=? and c.status='ACTIVE' and x.level_no>?",
                  a.id,
                  a.duration)
              == 0,
          "A published plan extends beyond this duration.");
    }
    r.persist(
        "programs",
        a.id,
        edit,
        "name,duration,required_units,status",
        a.name,
        a.duration,
        a.required_units,
        a.status);
    r.audit(
        p.getName(),
        "PROGRAM",
        "programs",
        a.id,
        (edit ? "Updated" : "Added") + " program · " + a.status,
        null);
  }

  record Rule(
      @NotBlank String needed,
      @NotNull @Pattern(regexp = "PRIOR|COREQUISITE|CONCURRENT|REVIEW") String kind) {}

  record Course(
      @NotBlank @Pattern(regexp = "[A-Z0-9._-]{1,24}") String id,
      @NotBlank @Size(max = 140) String name,
      @Min(1) @Max(12) int units,
      @NotNull @Pattern(regexp = "ACTIVE|INACTIVE|ARCHIVED") String status,
      @NotNull List<@Valid @NotNull Rule> rules) {}

  @GetMapping("/courses")
  Page courses(@RequestParam Map<String, String> query) {
    String sql = "select * from courses";
    String program = query.get("program");
    if (program != null && !program.isBlank())
      return r.page(
          query,
          sql
              + " where id in (select course from plan p join curricula c on p.curriculum=c.id"
              + " where c.program=?)",
          "id,name",
          "id,name,units,status",
          "status",
          program);
    return r.page(query, sql, "id,name", "id,name,units,status", "status");
  }

  @GetMapping("/courses/{id}")
  Map<String, Object> details(@PathVariable String id) {
    return Map.of(
        "rules",
        r.rows("select needed,kind from dependencies where course=? order by needed", id),
        "plans",
        r.rows(
            "select p.*,c.program from plan p join curricula c on c.id=p.curriculum where"
                + " p.course=?",
            id));
  }

  @RequestMapping(
      value = "/courses",
      method = {RequestMethod.POST, RequestMethod.PUT})
  void course(
      Principal p, @Valid @RequestBody Course a, jakarta.servlet.http.HttpServletRequest req) {
    boolean edit = req.getMethod().equals("PUT");
    // Serialize graph mutations only. Two concurrent reverse edges must not both commit.
    r.one("select id from registry_lock where id=2 for update");
    if (!"ACTIVE".equals(a.status))
      require(
          r.count(
                  "select count(*) from plan p join curricula c on p.curriculum=c.id where"
                      + " p.course=? and c.status='ACTIVE'",
                  a.id)
              == 0,
          "Retire active plans using this course first.");
    r.persist("courses", a.id, edit, "name,units,status", a.name, a.units, a.status);
    r.update("delete from dependencies where course=?", a.id);
    Set<String> unique = new HashSet<>();
    for (var rule : a.rules) {
      require(unique.add(rule.needed), "Each dependency must be unique.");
      r.update(
          "insert into dependencies(course,needed,kind) values(?,?,?)",
          a.id,
          rule.needed,
          rule.kind);
    }
    Map<String, List<String>> graph = new HashMap<>();
    for (var edge : r.rows("select course,needed from dependencies"))
      graph
          .computeIfAbsent((String) edge.get("course"), k -> new ArrayList<>())
          .add((String) edge.get("needed"));
    var queue = new ArrayDeque<>(unique);
    Set<String> visited = new HashSet<>();
    while (!queue.isEmpty()) {
      String next = queue.remove();
      require(!next.equals(a.id), "This dependency would form a cycle.");
      if (visited.add(next)) queue.addAll(graph.getOrDefault(next, List.of()));
    }
    r.audit(
        p.getName(),
        "COURSE",
        "courses",
        a.id,
        (edit ? "Updated" : "Added")
            + " course · "
            + a.units
            + " units · "
            + a.status
            + " · "
            + unique.size()
            + " requirements",
        null);
  }
}
