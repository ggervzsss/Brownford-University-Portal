package edu.brownford;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.*;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
class Errors {
  @ExceptionHandler(ResponseStatusException.class)
  ProblemDetail business(ResponseStatusException ex) {
    return ProblemDetail.forStatusAndDetail(ex.getStatusCode(), ex.getReason());
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  ProblemDetail conflict() {
    return ProblemDetail.forStatusAndDetail(
        HttpStatus.CONFLICT,
        "Check for duplicate codes or emails, missing references, or records still in use.");
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  ProblemDetail invalid(MethodArgumentNotValidException e) {
    var fields = new java.util.LinkedHashMap<String, String>();
    for (var field : e.getBindingResult().getFieldErrors())
      fields.putIfAbsent(field.getField(), field.getDefaultMessage());
    var detail =
        ProblemDetail.forStatusAndDetail(
            HttpStatus.BAD_REQUEST,
            fields.isEmpty()
                ? "Check the form."
                : fields.entrySet().iterator().next().toString().replace('=', ' '));
    detail.setProperty("fields", fields);
    return detail;
  }
}
