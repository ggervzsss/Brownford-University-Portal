package edu.brownford.communications;

import static edu.brownford.Registry.*;

import edu.brownford.Registry;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.time.LocalDate;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Transactional
class Inbox {
  private final Registry r;

  Inbox(Registry r) {
    this.r = r;
  }

  @GetMapping("/notices")
  Map<String, Object> inbox(Principal p, @RequestParam Map<String, String> query) {
    String user = p.getName();
    var items =
        r.page(
            query,
            "select id,message,page,seen,created,category,record_id from notices where not removed"
                + " and recipient=?",
            "message,category",
            "created,category,seen",
            "category,seen",
            user);
    return Map.of(
        "page",
        items,
        "unread",
        r.count(
            "select count(*) from notices where recipient=? and not seen and not removed", user));
  }

  @PutMapping("/notices/{id}")
  void read(Principal p, @PathVariable String id) {
    r.update(
        "update notices set seen=true where not removed and recipient=? and (id=? or ?='all')",
        p.getName(),
        id,
        id);
  }

  @DeleteMapping("/notices/{id}")
  void clear(Principal p, @PathVariable String id) {
    r.update(
        "update notices set removed=true where recipient=? and (id=? or (?='all' and seen))",
        p.getName(),
        id,
        id);
  }

  record Message(
      @NotBlank @Size(max = 300) String message,
      @NotNull @Pattern(regexp = "STUDENT|FACULTY|ADMIN") String audience) {}

  @PostMapping("/admin/announcements")
  void announce(Principal p, @Valid @RequestBody Message a) {
    r.broadcast(a.audience, a.message, "notifications", null);
    r.audit(p.getName(), "ANNOUNCEMENT", "notices", a.audience, "Sent announcement", null);
  }

  @GetMapping("/admin/events")
  Page log(@RequestParam Map<String, String> query) {
    return r.page(
        query,
        "select e.*,a.username from events e left join accounts a on a.id=e.actor",
        "actor,username,category,entity,record_id,message,reason",
        "created,actor,category,entity,username",
        "category,actor_role,actor,entity");
  }

  record Download(
      @NotBlank @Size(max = 80) String title, @Pattern(regexp = "PDF|XLSX|CSV") String format) {}

  @PostMapping("/downloads")
  void logDownload(Principal p, @Valid @RequestBody Download a) {
    r.audit(p.getName(), "REPORT", "download", a.format, "Requested " + a.title, null);
  }

  @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 3600000, initialDelay = 15000)
  public void deadlines() {
    r.one("select id from calendar_settings where id=1 for update");
    for (var t : r.rows("select * from terms where not closed")) {
      String period = t.get("academic_year") + " · term " + t.get("semester");
      for (boolean grade : new boolean[] {false, true}) {
        var date = LocalDate.parse(t.get(grade ? "grade_due" : "closes").toString());
        if (date.isBefore(LocalDate.now()) || date.isAfter(LocalDate.now().plusDays(7))) continue;
        String reminder = period + "-" + grade + "-" + date;
        for (var row :
            r.rows(
                "select id from accounts a where active and kind=? and not exists(select 1 from"
                    + " notices n where n.recipient=a.id and n.reminder=?)",
                grade ? "FACULTY" : "STUDENT",
                reminder))
          r.update(
              "insert into notices(id,recipient,message,page,category,reminder)"
                  + " values(?,?,?,?,'DEADLINE',?)",
              id(),
              row.get("id"),
              period + (grade ? " · Grades due " : " · Enrollment closes ") + date,
              grade ? "grading" : "enrollment",
              reminder);
      }
    }
  }
}
