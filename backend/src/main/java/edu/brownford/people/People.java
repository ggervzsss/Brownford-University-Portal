package edu.brownford.people;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.time.*;
import java.util.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/accounts")
@Transactional
public class People {
  final Registry r;
  final BCryptPasswordEncoder encoder;

  People(Registry r, BCryptPasswordEncoder encoder) {
    this.r = r;
    this.encoder = encoder;
  }

  public static final String PROFILE =
      """
      select a.id,a.name,a.email,a.kind,a.program,a.phone,a.address,a.active,a.username,a.university_id,
      a.first_name,a.middle_name,a.last_name,a.birth_date,a.gender,a.last_login,a.archived,a.admission,
      a.level_no,a.semester,a.pathway,a.curriculum,(select e.section_id from enrollments e where e.student=a.id and e.status in ('APPROVED','COMPLETED') order by e.academic_year desc,e.semester desc limit 1) as section_id
      from accounts a
      """;

  @GetMapping
  Page list(@RequestParam Map<String, String> query) {
    return r.page(
        query,
        PROFILE,
        "name,email,username,university_id,program",
        "name,university_id,email,kind,program,last_login,active,username",
        "kind,active,archived,program,curriculum,section_id");
  }

  @GetMapping("/{id}")
  Map<String, Object> details(@PathVariable String id) {
    return r.one(PROFILE + " where a.id=?", id);
  }

  record Account(
      String id,
      @NotBlank @Pattern(regexp = "[a-zA-Z0-9._-]{2,48}") String username,
      @NotBlank @Size(max = 60) String first_name,
      @Size(max = 60) String middle_name,
      @NotBlank @Size(max = 60) String last_name,
      @NotBlank @Email @Size(max = 150) String email,
      @NotNull @Pattern(regexp = "ADMIN|FACULTY|STUDENT") String kind,
      String program,
      String curriculum,
      @Min(1900) @Max(2200) Integer admission,
      @Min(1) @Max(8) Integer level_no,
      @Min(1) @Max(4) Integer semester,
      @Pattern(regexp = "REGULAR|TRANSFER|RETURNING|IRREGULAR") String pathway,
      @Past LocalDate birth_date,
      @Size(max = 40) String gender,
      @Size(max = 30) String phone,
      @Size(max = 240) String address,
      @Size(max = 64) String password,
      boolean active,
      boolean archived,
      @Size(max = 600) String reason) {}

  @RequestMapping(method = {RequestMethod.POST, RequestMethod.PUT})
  Map<String, String> save(
      Principal p, @Valid @RequestBody Account a, jakarta.servlet.http.HttpServletRequest req) {
    boolean edit = req.getMethod().equals("PUT"), student = "STUDENT".equals(a.kind);
    String key = edit ? a.id : id(), actor = p.getName();
    var old = edit ? r.one("select * from accounts where id=? for update", key) : Map.of();
    boolean roleChange = edit && !a.kind.equals(old.get("kind"));
    boolean enabled = a.active && !a.archived;
    require(
        !actor.equals(key) || enabled && !roleChange,
        "You cannot disable or change your own role.");
    require(
        !a.username.matches("(?i)[sf]-[0-9]{2}-[0-9]+")
            || a.username.equalsIgnoreCase((String) old.get("username")),
        "University ID formats are reserved.");
    if (roleChange) {
      require(
          r.count("select count(*) from enrollments where student=?", key)
                  + r.count("select count(*) from offerings where faculty=?", key)
                  + r.count(
                      "select count(*) from registrations where encoded_by=? or instructor=?",
                      key,
                      key)
                  + r.count("select count(*) from credits where student=?", key)
              == 0,
          "This role has academic history. Use a separate account.");
    }
    if (edit && !enabled && "FACULTY".equals(old.get("kind")))
      require(
          r.count(
                  "select count(*) from offerings o join sections s on o.section_id=s.id join terms"
                      + " t on t.academic_year=s.academic_year and t.semester=s.semester where"
                      + " o.faculty=? and not t.closed",
                  key)
              == 0,
          "Reassign current classes first.");
    String curriculum = null;
    if (student) {
      require(a.admission != null && a.program != null, "Select a program and admission year.");
      curriculum = a.curriculum;
      if (curriculum == null || curriculum.isBlank())
        curriculum =
            (String)
                r.one(
                        "select id from curricula where program=? and status='ACTIVE' and"
                            + " effective<=? order by effective desc limit 1",
                        a.program,
                        a.admission)
                    .get("id");
      if (!curriculum.equals(old.get("curriculum")))
        require(
            r.count(
                    "select count(*) from curricula c join programs g on c.program=g.id where"
                        + " c.id=? and c.program=? and c.status='ACTIVE' and g.status='ACTIVE' and"
                        + " (c.effective<=? or ?)",
                    curriculum,
                    a.program,
                    a.admission,
                    edit)
                == 1,
            "Choose a published curriculum for this cohort.");
      else
        require(
            a.program.equals(old.get("program")), "The curriculum belongs to a different program.");
    }
    boolean shift = edit && !Objects.equals(old.get("curriculum"), curriculum);
    if (shift)
      require(
          r.count(
                  "select count(*) from enrollments where student=? and status in"
                      + " ('PENDING','APPROVED')",
                  key)
              == 0,
          "Resolve ongoing enrollments before transferring.");
    boolean reset = a.password != null && !a.password.isBlank();
    if (roleChange || shift || edit && reset || a.archived)
      require(a.reason != null && !a.reason.isBlank(), "Explain the sensitive account change.");
    if (!edit || reset)
      require(
          reset
              && a.password.strip().length() >= 12
              && a.password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 72,
          "Use 12 or more characters and at most 72 bytes.");
    String schoolId = edit && !roleChange ? (String) old.get("university_id") : generate(a.kind);
    require(
        r.count(
                "select count(*) from accounts where id<>? and (lower(university_id)=lower(?) or"
                    + " username=lower(?))",
                key,
                a.username,
                schoolId)
            == 0,
        "That login is already in use.");
    String fullName =
        (a.first_name + " " + Objects.toString(a.middle_name, "") + " " + a.last_name)
            .replaceAll(" +", " ")
            .strip();
    require(fullName.length() <= 100, "Use at most 100 characters for the combined name.");
    r.persist(
        "accounts",
        key,
        edit,
        "username,university_id,name,first_name,middle_name,last_name,email,kind,program,curriculum,admission,level_no,semester,pathway,birth_date,gender,phone,address,password_hash,active,archived",
        a.username.toLowerCase(Locale.ROOT),
        schoolId,
        fullName,
        a.first_name,
        a.middle_name,
        a.last_name,
        a.email.toLowerCase(Locale.ROOT),
        a.kind,
        student ? a.program : null,
        curriculum,
        student ? a.admission : null,
        Objects.requireNonNullElse(a.level_no, 1),
        Objects.requireNonNullElse(a.semester, 1),
        Objects.requireNonNullElse(a.pathway, "REGULAR"),
        a.birth_date,
        a.gender,
        a.phone,
        a.address,
        reset ? encoder.encode(a.password) : old.get("password_hash"),
        enabled,
        a.archived);
    if (edit && (roleChange || reset || enabled != (boolean) old.get("active")))
      r.update("update accounts set revision=revision+1 where id=?", key);
    String change =
        !edit
            ? "Created account"
            : a.archived
                ? "Archived account"
                : reset
                    ? "Reset password"
                    : roleChange
                        ? "Changed role"
                        : shift
                            ? "Transferred from " + old.get("curriculum") + " to " + curriculum
                            : "Updated account";
    r.audit(
        actor,
        "ACCOUNT",
        "accounts",
        key,
        change + " · " + a.kind + " · " + (enabled ? "active" : "inactive"),
        a.reason);
    r.notifyUser(
        key, change + " · Contact the registrar if you did not expect this change.", "profile");
    return Map.of("id", key, "university_id", schoolId);
  }

  private String generate(String role) {
    String prefix =
        switch (role) {
          case "STUDENT" -> "S";
          case "FACULTY" -> "F";
          default -> "A";
        };
    int year = Year.now().getValue() % 100;
    String candidate;
    do {
      r.update(
          "update identifier_counters set serial_no=serial_no+1 where prefix=? and year_code=?",
          prefix,
          year);
      int serial =
          r.count(
              "select serial_no from identifier_counters where prefix=? and year_code=?",
              prefix,
              year);
      require(
          serial <= (role.equals("FACULTY") ? 9999 : 99999),
          "No available identifiers in this year.");
      candidate =
          String.format(
              Locale.ROOT,
              "%s-%02d-%0" + (role.equals("FACULTY") ? 4 : 5) + "d",
              prefix,
              year,
              serial);
    } while (r.count(
            "select count(*) from accounts where university_id=? or username=lower(?)",
            candidate,
            candidate)
        > 0);
    return candidate;
  }
}
