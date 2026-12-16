package edu.brownford.enrollment;

import static edu.brownford.Registry.*;

import edu.brownford.enrollment.EnrollmentService.Request;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
class EnrollmentController {
  final EnrollmentService service;

  EnrollmentController(EnrollmentService service) {
    this.service = service;
  }

  @PostMapping("/student/enrollments")
  Map<String, String> apply(Principal p, @Valid @RequestBody Request a) {
    require(a.override_reason() == null, "Exceptions must be recorded by the registrar.");
    return Map.of("id", service.submit(p.getName(), p.getName(), a, false, null));
  }

  record Batch(
      @NotEmpty @Size(max = 100) List<@NotBlank String> students,
      @NotNull @Valid Request request,
      boolean approve) {}

  record Result(String key, boolean success, String message) {}

  private List<Result> independent(List<String> keys, java.util.function.Consumer<String> action) {
    List<Result> results = new ArrayList<>();
    for (String key : keys) {
      try {
        action.accept(key);
        results.add(new Result(key, true, "Saved"));
      } catch (ResponseStatusException ex) {
        results.add(new Result(key, false, ex.getReason()));
      } catch (org.springframework.dao.DataAccessException ex) {
        results.add(new Result(key, false, "Database conflict. Refresh and retry."));
      }
    }
    return results;
  }

  @PostMapping("/admin/batch")
  List<Result> batch(Principal p, @Valid @RequestBody Batch b) {
    return independent(
        b.students, key -> service.submit(p.getName(), key, b.request, b.approve, null));
  }

  @PutMapping("/admin/enrollments/{id}")
  void edit(
      Principal p,
      @PathVariable String id,
      @RequestParam String student,
      @Valid @RequestBody Request a) {
    service.submit(p.getName(), student, a, false, id);
  }

  record Reason(@Size(max = 600) String reason) {}

  @PutMapping("/admin/enrollments/{id}/{status}")
  void decide(
      Principal p,
      @PathVariable String id,
      @PathVariable String status,
      @Valid @RequestBody(required = false) Reason a) {
    service.decide(p.getName(), id, status, a == null ? null : a.reason);
  }

  record Actions(
      @NotEmpty @Size(max = 100) List<@NotBlank String> ids,
      @NotNull @Pattern(regexp = "APPROVED|DECLINED") String status,
      @Size(max = 600) String reason) {}

  @PostMapping("/admin/decisions")
  List<Result> bulk(Principal p, @Valid @RequestBody Actions a) {
    return independent(a.ids, key -> service.decide(p.getName(), key, a.status, a.reason));
  }
}
