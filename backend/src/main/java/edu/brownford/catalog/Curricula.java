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
@Transactional
@RequestMapping("/api/admin/catalog")
class Curricula {
  private final Registry r;

  Curricula(Registry r) {
    this.r = r;
  }

  @GetMapping("/curricula")
  Page list(@RequestParam Map<String, String> query) {
    return r.page(
        query,
        """
        select c.*,coalesce(c.target_units,g.required_units) as declared,
         (select coalesce(sum(coalesce(p.units,k.units)),0) from plan p join courses k on p.course=k.id where p.curriculum=c.id) as calculated,
         (select count(*) from plan p join plan_rules d on d.assignment=p.id where p.curriculum=c.id and d.kind='REVIEW') as warnings
        from curricula c join programs g on c.program=g.id
        """,
        "id,name,program,description",
        "id,program,name,effective,status,calculated",
        "program,status");
  }

  record Version(
      @NotBlank @Pattern(regexp = "[A-Z0-9._-]{1,36}") String id,
      @NotBlank @Size(max = 140) String name,
      @NotBlank String program,
      @Min(1900) @Max(2200) int effective,
      @Size(max = 600) String description,
      String copy) {}

  @RequestMapping(
      value = "/curricula",
      method = {RequestMethod.POST, RequestMethod.PUT})
  void save(
      Principal p, @Valid @RequestBody Version a, jakarta.servlet.http.HttpServletRequest req) {
    boolean edit = req.getMethod().equals("PUT");
    if (edit)
      require(
          draft(a.id).get("program").equals(a.program),
          "A curriculum cannot move between programs.");
    r.persist(
        "curricula",
        a.id,
        edit,
        "name,program,effective,description,status",
        a.name,
        a.program,
        a.effective,
        a.description,
        "DRAFT");
    if (!edit && a.copy != null && !a.copy.isBlank()) {
      r.one("select id from curricula where id=? and program=?", a.copy, a.program);
      for (var row : r.rows("select * from plan where curriculum=?", a.copy))
        r.update(
            "insert into plan(id,curriculum,course,level_no,semester,mandatory)"
                + " values(?,?,?,?,?,?)",
            id(),
            a.id,
            row.get("course"),
            row.get("level_no"),
            row.get("semester"),
            row.get("mandatory"));
    }
    log(p, a.id, edit ? "Edited draft" : "Created draft");
  }

  private void log(Principal p, String key, String msg) {
    r.audit(p.getName(), "CURRICULUM", "curricula", key, msg, null);
  }

  private Map<String, Object> draft(String id) {
    var row = r.one("select * from curricula where id=? for update", id);
    require(
        "DRAFT".equals(row.get("status")),
        "Published curricula are frozen. Duplicate this version to make changes.");
    return row;
  }

  record Assignment(
      @NotBlank String curriculum,
      @NotBlank String course,
      @Min(1) @Max(8) int level_no,
      @Min(1) @Max(4) int semester,
      boolean mandatory) {}

  @PostMapping("/plan")
  void assign(Principal p, @Valid @RequestBody Assignment a) {
    draft(a.curriculum);
    require(
        r.count("select count(*) from courses where id=? and status='ACTIVE'", a.course) == 1,
        "Choose an active course.");
    r.update(
        "insert into plan(id,curriculum,course,level_no,semester,mandatory) values(?,?,?,?,?,?)",
        id(),
        a.curriculum,
        a.course,
        a.level_no,
        a.semester,
        a.mandatory);
    log(p, a.curriculum, "Assigned " + a.course);
  }

  @DeleteMapping("/plan/{id}")
  void unassign(Principal p, @PathVariable String id) {
    var row = r.one("select * from plan where id=?", id);
    String code = (String) row.get("curriculum");
    draft(code);
    r.update("delete from plan where id=?", id);
    log(p, code, "Removed " + row.get("course"));
  }

  @PutMapping("/curricula/{id}/{action}")
  void lifecycle(Principal p, @PathVariable String id, @PathVariable String action) {
    if ("retire".equals(action)) {
      require(
          r.update("update curricula set status='RETIRED' where id=? and status='ACTIVE'", id) == 1,
          "Select an active version.");
      log(p, id, "Retired from new admissions");
      return;
    }
    require("activate".equals(action), "Unknown action.");
    var version = draft(id);
    r.one("select id from registry_lock where id=2 for update");
    var program =
        r.one(
            "select * from programs where id=? and status='ACTIVE' for update",
            version.get("program"));
    require(
        r.count("select count(*) from plan where curriculum=?", id) > 0,
        "Add courses before activation.");
    require(
        r.count(
                "select count(*) from plan p join courses k on k.id=p.course where p.curriculum=?"
                    + " and (p.level_no>? or k.status<>'ACTIVE')",
                id,
                program.get("duration"))
            == 0,
        "Check program duration and course status.");
    var invalid =
        r.rows(
            """
            select p.course,d.needed from plan p join dependencies d on p.course=d.course
            left join plan x on x.curriculum=p.curriculum and x.course=d.needed
            where p.curriculum=? and (x.id is null or x.level_no*10+x.semester>p.level_no*10+p.semester
            or (d.kind='PRIOR' and x.level_no=p.level_no and x.semester=p.semester))
            """,
            id);
    require(
        invalid.isEmpty(),
        "Missing or incorrectly sequenced requirements " + invalid.stream().limit(3).toList());
    r.update(
        "update plan set title=(select name from courses where id=plan.course),units=(select units"
            + " from courses where id=plan.course) where curriculum=?",
        id);
    r.update(
        "insert into plan_rules select p.id,d.needed,d.kind,d.kind from plan p join dependencies d"
            + " on d.course=p.course where p.curriculum=?",
        id);
    r.update(
        "update curricula set status='ACTIVE',target_units=? where id=?",
        program.get("required_units"),
        id);
    log(p, id, "Published version and fixed course requirements");
  }
}
