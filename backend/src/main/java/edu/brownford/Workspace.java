package edu.brownford;

import static edu.brownford.Registry.require;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class Workspace {
  final Registry r;
  final BCryptPasswordEncoder encoder;

  @Value("${portal.demo}")
  boolean demo;

  Workspace(Registry r, BCryptPasswordEncoder encoder) {
    this.r = r;
    this.encoder = encoder;
  }

  @GetMapping("/session")
  Map<String, Object> session(Principal p, CsrfToken csrf) {
    return Map.of("authenticated", p != null, "token", csrf.getToken(), "demo", demo);
  }

  @GetMapping("/workspace")
  @Transactional(readOnly = true)
  Map<String, Object> load(Principal p) {
    String id = p.getName();
    String fields = "id,name,email,kind,program,phone,address,active";
    var me = r.one("select " + fields + " from accounts where id=?", id);
    boolean admin = "ADMIN".equals(me.get("kind")), student = "STUDENT".equals(me.get("kind"));
    var data = new HashMap<String, Object>();
    data.put("me", me);
    data.put(
        "notices",
        r.rows("select * from notices where recipient=? order by created desc limit 100", id));
    data.put("programs", r.rows("select * from programs order by id"));
    data.put("courses", r.rows("select * from courses order by id"));
    data.put("curricula", r.rows("select * from curricula order by effective desc"));
    data.put("plan", r.rows("select * from plan order by level_no,semester,course"));
    data.put(
        "sections",
        r.rows(
            """
            select s.*,c.program,(select count(*) from enrollments e where e.section_id=s.id and e.status='APPROVED') as occupied
            from sections s join curricula c on c.id=s.curriculum order by academic_year desc,s.id
            """));
    String offerings =
        """
        select o.*,a.name as instructor from offerings o join accounts a on a.id=o.faculty
        """;
    data.put(
        "offerings",
        admin || student
            ? r.rows(offerings + " order by weekday,starts")
            : r.rows(offerings + " where o.faculty=? order by weekday,starts", id));
    data.put(
        "meetings",
        admin || student
            ? r.rows("select * from meetings order by weekday,starts")
            : r.rows(
                "select m.* from meetings m join offerings o on m.offering=o.id where o.faculty=?"
                    + " order by m.weekday,m.starts",
                id));
    String history =
        """
        select e.*,a.name as student_name from enrollments e join accounts a on a.id=e.student
        """;
    String grades =
        """
        select g.*,e.student,e.status,a.name as student_name,o.course,o.section_id
        from registrations g join enrollments e on e.id=g.enrollment join accounts a on a.id=e.student
        join offerings o on o.id=g.offering
        """;
    if (admin) {
      data.put("accounts", r.rows("select " + fields + " from accounts order by name"));
      data.put("events", r.rows("select * from events order by created desc limit 500"));
      data.put("enrollments", r.rows(history + " order by e.created desc"));
      data.put("registrations", r.rows(grades + " order by a.name"));
    } else if (student) {
      data.put("enrollments", r.rows(history + " where e.student=? order by e.created desc", id));
      data.put("registrations", r.rows(grades + " where e.student=?", id));
    } else {
      data.put(
          "registrations",
          r.rows(
              grades
                  + " where o.faculty=? and e.status in ('APPROVED','COMPLETED') order by a.name",
              id));
    }
    return data;
  }

  @PutMapping("/notices/{id}")
  void seen(Principal p, @PathVariable String id) {
    r.update(
        "update notices set seen=true where recipient=? and (id=? or ?='all')",
        p.getName(),
        id,
        id);
  }

  record Profile(@Size(max = 30) String phone, @Size(max = 240) String address) {}

  @PutMapping("/profile")
  @Transactional
  void profile(Principal p, @Valid @RequestBody Profile form) {
    r.update(
        "update accounts set phone=?,address=? where id=?",
        form.phone(),
        form.address(),
        p.getName());
    r.event(p.getName(), "Updated contact details");
  }

  record Password(@NotBlank String current, @NotBlank @Size(min = 12, max = 64) String password) {}

  @PutMapping("/password")
  @Transactional
  void password(Principal p, @Valid @RequestBody Password form) {
    var hash =
        (String)
            r.one("select password_hash from accounts where id=? for update", p.getName())
                .get("password_hash");
    require(encoder.matches(form.current(), hash), "Current password is incorrect.");
    require(
        form.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 72,
        "Password exceeds 72 bytes.");
    r.update(
        "update accounts set password_hash=?,revision=revision+1 where id=?",
        encoder.encode(form.password()),
        p.getName());
    r.event(p.getName(), "Changed password");
  }
}
