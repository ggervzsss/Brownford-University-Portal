package edu.brownford;

import static edu.brownford.Registry.require;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
@Transactional
class Administration {
  private final Registry r;
  private final BCryptPasswordEncoder encoder;

  Administration(Registry r, BCryptPasswordEncoder encoder) {
    this.r = r;
    this.encoder = encoder;
  }

  record Account(
      @NotBlank @Pattern(regexp = "[A-Za-z0-9.-]{2,48}") String id,
      @NotBlank @Size(max = 100) String name,
      @NotBlank @Email @Size(max = 150) String email,
      @NotNull @Pattern(regexp = "ADMIN|FACULTY|STUDENT") String kind,
      String program,
      @Size(max = 64) String password,
      @NotNull Boolean active) {}

  @PostMapping("/accounts")
  void create(Principal p, @Valid @RequestBody Account a) {
    r.lock();
    require(
        a.password() != null && a.password().strip().length() >= 12,
        "Use at least 12 characters for the initial password.");
    require(
        r.count("select count(*) from accounts where lower(id)=lower(?)", a.id()) == 0,
        "This ID is taken.");
    r.update(
        "insert into accounts(id,name,email,kind,program,active,password_hash)"
            + " values(?,?,?,?,?,?,?)",
        a.id(),
        a.name(),
        a.email().toLowerCase(Locale.ROOT),
        a.kind(),
        program(a),
        a.active(),
        encode(a.password()));
    r.event(p.getName(), "Created account " + a.id());
  }

  private String encode(String password) {
    require(
        password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 72,
        "Password exceeds 72 bytes.");
    return encoder.encode(password);
  }

  private String program(Account a) {
    if (!a.kind().equals("STUDENT")) return null;
    require(a.program() != null && !a.program().isBlank(), "Choose a program for the student.");
    return a.program();
  }

  @PutMapping("/accounts")
  void edit(Principal p, @Valid @RequestBody Account a) {
    r.lock();
    var old = r.one("select * from accounts where id=?", a.id());
    require(old.get("kind").equals(a.kind()), "Account roles are permanent.");
    require(a.active() || !a.id().equals(p.getName()), "You cannot disable your own account.");
    require(
        Objects.equals(old.get("program"), program(a))
            || r.count(
                    "select count(*) from enrollments where student=? and status<>'DECLINED'",
                    a.id())
                == 0,
        "A student with an enrollment cannot change programs here.");
    r.update(
        "update accounts set name=?,email=?,program=?,active=?,revision=revision+case when"
            + " active<>? then 1 else 0 end where id=?",
        a.name(),
        a.email().toLowerCase(Locale.ROOT),
        program(a),
        a.active(),
        a.active(),
        a.id());
    if (a.password() != null && !a.password().isBlank()) {
      require(a.password().strip().length() >= 12, "Use at least 12 characters.");
      r.update(
          "update accounts set revision=revision+1,password_hash=? where id=?",
          encode(a.password()),
          a.id());
    }
    r.event(p.getName(), "Updated account " + a.id());
  }

  record Item(
      @NotBlank @Pattern(regexp = "[A-Za-z0-9._-]{1,36}") String id,
      @Size(max = 140) String name,
      String program,
      Integer effective,
      Integer units,
      String prerequisite,
      String corequisite,
      String curriculum,
      String course,
      Integer level_no,
      Integer semester,
      Integer academic_year,
      Integer capacity,
      Boolean active,
      String offering,
      String section_id,
      String faculty,
      Integer weekday,
      @Pattern(regexp = "([01][0-9]|2[0-3]):[0-5][0-9]") String starts,
      @Pattern(regexp = "([01][0-9]|2[0-3]):[0-5][0-9]") String ends,
      @Size(max = 60) String room) {}

  private static final Set<String> TABLES =
      Set.of("programs", "curricula", "courses", "plan", "sections", "offerings", "meetings");

  private static boolean between(Integer v, int lo, int hi) {
    return v != null && v >= lo && v <= hi;
  }

  private static boolean present(String v) {
    return v != null && !v.isBlank();
  }

  @PostMapping("/catalog/{table}")
  void add(Principal p, @PathVariable String table, @Valid @RequestBody Item a) {
    save(p, table, a, false);
  }

  @PutMapping("/catalog/{table}")
  void edit(Principal p, @PathVariable String table, @Valid @RequestBody Item a) {
    save(p, table, a, true);
  }

  private void save(Principal p, String table, Item a, boolean editing) {
    require(TABLES.contains(table), "Unknown catalog.");
    r.lock();
    if (editing) r.one("select id from " + table + " where id=?", a.id());
    if (Set.of("programs", "curricula", "courses").contains(table))
      require(present(a.name()), "A name is required.");
    if (Set.of("plan", "sections").contains(table))
      require(
          between(a.level_no(), 1, 8) && between(a.semester(), 1, 2),
          "Choose a valid year level and semester.");
    switch (table) {
      case "programs" -> write(table, a.id(), editing, "name", a.name());
      case "curricula" -> {
        require(between(a.effective(), 1900, 2200), "Check the effective year.");
        if (editing)
          require(
              r.count(
                      "select count(*) from sections s join curricula c on c.id=s.curriculum where"
                          + " c.id=? and c.program<>?",
                      a.id(),
                      a.program())
                  == 0,
              "Curriculum already assigned to sections.");
        write(
            table, a.id(), editing, "program,effective,name", a.program(), a.effective(), a.name());
      }
      case "courses" -> {
        require(between(a.units(), 1, 12), "Choose 1 to 12 units.");
        write(
            table,
            a.id(),
            editing,
            "name,units,prerequisite,corequisite",
            a.name(),
            a.units(),
            a.prerequisite(),
            a.corequisite());
      }
      case "plan" ->
          write(
              table,
              a.id(),
              editing,
              "curriculum,course,level_no,semester",
              a.curriculum(),
              a.course(),
              a.level_no(),
              a.semester());
      case "sections" -> {
        require(
            between(a.academic_year(), 1900, 2200) && between(a.capacity(), 1, 1000),
            "Check the school year and capacity.");
        if (editing) {
          require(
              r.count(
                      "select count(*) from enrollments where section_id=? and status='APPROVED'",
                      a.id())
                  <= a.capacity(),
              "Capacity is below current enrollment.");
          require(
              r.count(
                      "select count(*) from offerings o join sections s on s.id=o.section_id where"
                          + " s.id=? and (s.academic_year<>? or s.semester<>? or s.level_no<>? or"
                          + " s.curriculum<>?)",
                      a.id(),
                      a.academic_year(),
                      a.semester(),
                      a.level_no(),
                      a.curriculum())
                  == 0,
              "Remove assigned classes before changing the term or curriculum.");
        }
        write(
            table,
            a.id(),
            editing,
            "curriculum,level_no,semester,academic_year,capacity,active",
            a.curriculum(),
            a.level_no(),
            a.semester(),
            a.academic_year(),
            a.capacity(),
            a.active());
      }
      case "offerings" -> schedule(a, editing);
      case "meetings" -> {
        checkTime(a);
        write(
            table,
            a.id(),
            editing,
            "offering,weekday,starts,ends,room",
            a.offering(),
            a.weekday(),
            a.starts(),
            a.ends(),
            a.room().trim());
      }
    }
    checkPlan();
    if (table.equals("offerings") || table.equals("meetings"))
      checkConflicts(table.equals("offerings") ? a.id() : a.offering());
    r.event(p.getName(), (editing ? "Updated " : "Added ") + table + " record " + a.id());
  }

  private void checkTime(Item a) {
    require(
        between(a.weekday(), 1, 7)
            && present(a.room())
            && present(a.starts())
            && present(a.ends())
            && a.starts().compareTo(a.ends()) < 0,
        "Check the day, room and time range.");
  }

  private void schedule(Item a, boolean editing) {
    checkTime(a);
    require(
        r.count(
                "select count(*) from accounts where id=? and kind='FACULTY' and active=true",
                a.faculty())
            == 1,
        "Choose an active faculty member.");
    if (editing)
      require(
          r.count(
                  "select count(*) from registrations g join offerings o on o.id=g.offering where"
                      + " o.id=? and (o.course<>? or o.section_id<>?)",
                  a.id(),
                  a.course(),
                  a.section_id())
              == 0,
          "This class has enrollment records.");
    write(
        "offerings",
        a.id(),
        editing,
        "section_id,course,faculty,weekday,starts,ends,room",
        a.section_id(),
        a.course(),
        a.faculty(),
        a.weekday(),
        a.starts(),
        a.ends(),
        a.room().trim());
    r.notifyUser(
        a.faculty(), "Schedule updated for " + a.course() + " in " + a.section_id(), "schedule");
  }

  private void checkConflicts(String offering) {
    require(
        r.count(
                """
                select count(*) from timetable t join sections a on a.id=t.section_id
                join timetable other on other.weekday=t.weekday and other.starts<t.ends and other.ends>t.starts
                join sections b on b.id=other.section_id and b.academic_year=a.academic_year and b.semester=a.semester
                where t.offering_id=? and (other.slot_id<>t.slot_id or other.offering_id<>t.offering_id)
                and (other.section_id=t.section_id or other.faculty=t.faculty or lower(other.room)=lower(t.room))
                """,
                offering)
            == 0,
        "The room, instructor or section already has a class at this time.");
  }

  private void checkPlan() {
    require(
        r.count(
                """
                select count(*) from offerings o join sections s on o.section_id=s.id where not exists
                (select 1 from plan p where p.curriculum=s.curriculum and p.level_no=s.level_no and p.semester=s.semester and p.course=o.course)
                """)
            == 0,
        "Scheduled courses must belong to the section’s curriculum and term.");
  }

  // Only server-defined table and column names reach this method. All field values are bound.
  private void write(String table, String id, boolean editing, String fields, Object... values) {
    var args = new ArrayList<>(Arrays.asList(values));
    args.add(id);
    String sql =
        editing
            ? "update " + table + " set " + fields.replace(",", "=?,") + "=? where id=?"
            : "insert into "
                + table
                + "("
                + fields
                + ",id) values("
                + "?,".repeat(values.length)
                + "?)";
    r.update(sql, args.toArray());
  }

  @DeleteMapping("/catalog/{table}/{id}")
  void delete(Principal p, @PathVariable String table, @PathVariable String id) {
    require(TABLES.contains(table), "Unknown catalog.");
    r.lock();
    require(r.update("delete from " + table + " where id=?", id) == 1, "Record unavailable.");
    checkPlan();
    r.event(p.getName(), "Removed " + table + " record " + id);
  }

  record Message(
      @NotBlank @Size(max = 300) String message,
      @NotNull @Pattern(regexp = "STUDENT|ADMIN|FACULTY") String audience) {}

  @PostMapping("/announcements")
  void announce(Principal p, @Valid @RequestBody Message m) {
    for (var user : r.rows("select id from accounts where active=true and kind=?", m.audience()))
      r.notifyUser((String) user.get("id"), m.message(), "notifications");
    r.event(p.getName(), "Sent announcement to " + m.audience());
  }
}
