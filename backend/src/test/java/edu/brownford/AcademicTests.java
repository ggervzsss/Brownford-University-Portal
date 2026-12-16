package edu.brownford;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import edu.brownford.records.Performance;
import java.math.BigDecimal;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(
    properties = {
      "spring.datasource.url=${TEST_DB_URL:jdbc:h2:mem:tests;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE}",
      "portal.demo=true"
    })
@AutoConfigureMockMvc
@Transactional
class AcademicTests {
  @Autowired Registry r;
  @Autowired MockMvc api;
  @Autowired Performance performance;

  ResultActions call(MockHttpServletRequestBuilder req, String actor, String json)
      throws Exception {
    String role =
        switch (actor) {
          case "admin" -> "ADMIN";
          case "faculty", "F-26-0002" -> "FACULTY";
          default -> "STUDENT";
        };
    return api.perform(
        req.with(csrf())
            .with(user(actor).roles(role))
            .contentType("application/json")
            .content(json));
  }

  static final String REQUEST =
      """
      {"section":"CS-1A","offerings":["CS101","GE101","CS102","MTH101"]}
      """;
  static final String NEXT =
      """
      {"section":"CS-1A-2","offerings":["CS201"]}
      """;

  @Test
  void referenceCatalog() {
    assertThat(r.count("select count(*) from plan where curriculum<>'CS-2025'")).isEqualTo(123);
    assertThat(r.count("select count(*) from courses")).isEqualTo(104);
    assertThat(r.count("select count(*) from dependencies where kind='REVIEW'")).isEqualTo(11);
    assertThat(
            r.count(
                "select count(*) from dependencies where course in"
                    + " ('STAT104','FINMAN201','BUSPOL301','ACCTG401')"))
        .isEqualTo(8);
    assertThat(
            r.count(
                "select count(*) from curricula c where c.target_units<>(select sum(units) from"
                    + " plan p where p.curriculum=c.id)"))
        .isEqualTo(5);
  }

  @Test
  void activePlanIsFrozen() throws Exception {
    call(
            post("/api/admin/catalog/plan"),
            "admin",
            """
            {"curriculum":"BSIT-2025","level_no":1,"semester":1,"course":"CS101","mandatory":true}
            """)
        .andExpect(status().isConflict());
    call(
            post("/api/admin/catalog/curricula"),
            "admin",
            """
            {"id":"IT-27","program":"BSIT","effective":2027,"name":"IT revision","copy":"BSIT-2025"}
            """)
        .andExpect(status().isOk());
    call(put("/api/admin/catalog/curricula/IT-27/activate"), "admin", "")
        .andExpect(status().isOk());
    assertThat(r.count("select count(*) from plan where curriculum='IT-27' and units is null"))
        .isZero();
  }

  @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
  @Test
  void graphCycleRollsBack() throws Exception {
    call(
            put("/api/admin/catalog/courses"),
            "admin",
            """
            {"id":"CS102","name":"New","units":5,"status":"ACTIVE","rules":[{"kind":"PRIOR","needed":"CS201"}]}
            """)
        .andExpect(status().isConflict());
    assertThat(r.count("select count(*) from dependencies where course='CS102'")).isZero();
  }

  @Test
  void requiredAndActiveChecks() throws Exception {
    call(
            post("/api/student/enrollments"),
            "newstudent",
            """
            {"section":"CS-1A","offerings":["CS102"]}
            """)
        .andExpect(status().isConflict());
    r.update("update accounts set active=false where id='S-26-00003'");
    call(put("/api/admin/enrollments/S-26-00003/APPROVED"), "admin", "")
        .andExpect(status().isConflict());
  }

  private void finish(String result) {
    r.update("update enrollments set status='COMPLETED' where id='student'");
    r.update(
        "update registrations set grade_state='PUBLISHED',encoded_by=instructor,result='1.50' where"
            + " enrollment='student'");
    r.update("update registrations set result=? where id='studentCS102'", result);
  }

  @Test
  void approvalRechecksPrerequisite() throws Exception {
    finish("2.00");
    call(post("/api/student/enrollments"), "student", NEXT).andExpect(status().isOk());
    r.update("update registrations set result='5.00' where id='studentCS102'");
    var id =
        r.one("select id from enrollments where student='student' and status='PENDING'").get("id");
    call(put("/api/admin/enrollments/" + id + "/APPROVED"), "admin", "")
        .andExpect(status().isConflict());
  }

  @ParameterizedTest
  @ValueSource(strings = {"INC", "DRP", "5.00"})
  void failedAttemptsCanRepeat(String result) throws Exception {
    finish(result);
    call(post("/api/student/enrollments"), "student", NEXT).andExpect(status().isConflict());
    assertThat(performance.transcript("student").cumulative().earned()).isEqualTo(9);
    r.update(
        "insert into terms(academic_year,semester,begins,finishes,opens,closes,grade_due) select"
            + " 2027,semester,begins,finishes,opens,closes,grade_due from terms where"
            + " academic_year=2026 and semester=1");
    r.update(
        "insert into sections(id,curriculum,academic_year,semester,level_no,capacity,active)"
            + " values('REPEAT','CS-2025',2027,1,1,2,true)");
    r.update(
        "insert into offerings"
            + " values('repeat','REPEAT','CS102','faculty',2,'10:00','11:00','Lab')");
    call(
            post("/api/student/enrollments"),
            "student",
            """
            {"section":"REPEAT","offerings":["repeat"]}
            """)
        .andExpect(status().isOk());
  }

  @Test
  void draftsArePrivateAndFinalizedGradesLocked() throws Exception {
    call(get("/api/student/records"), "student", "").andExpect(jsonPath("$.history").isEmpty());
    finish("1.50");
    r.update("update courses set units=4,name='New title' where id='CS102'");
    r.update("update offerings set faculty='F-26-0002' where id='CS102'");
    call(
            post("/api/faculty/corrections/studentCS102"),
            "F-26-0002",
            """
            {"midterm":"5.00","finals":"5.00","reason":"Reassigned"}
            """)
        .andExpect(status().isNotFound());
    assertThat(performance.transcript("student").cumulative().earned()).isEqualTo(12);
    call(
            post("/api/faculty/corrections/studentCS102"),
            "faculty",
            """
            {"midterm":"2.00","finals":"2.00","reason":"Encoding error"}
            """)
        .andExpect(status().isOk());
    var change = r.one("select id from corrections where registration='studentCS102'").get("id");
    call(
            put("/api/admin/corrections/" + change),
            "admin",
            """
            {"approve":true,"reason":"Confirmed"}
            """)
        .andExpect(status().isOk());
    assertThat(performance.transcript("student").cumulative().gpa()).isEqualByComparingTo("1.625");
  }

  @Test
  void completedStillOccupiesSeat() throws Exception {
    finish("2.00");
    r.update("update sections set capacity=2 where id='CS-1A'");
    call(put("/api/admin/enrollments/S-26-00003/APPROVED"), "admin", "")
        .andExpect(status().isConflict());
  }

  @Test
  void standing() {
    assertThat(performance.standing(new BigDecimal("1.50"))).isEqualTo("President's Lister");
    assertThat(performance.standing(new BigDecimal("1.75"))).isEqualTo("Dean's Lister");
    assertThat(performance.standing(new BigDecimal("3.00"))).isEqualTo("Good Standing");
    assertThat(performance.standing(new BigDecimal("3.001"))).isEqualTo("Probation");
  }

  @Test
  void filtersAndIsolation() throws Exception {
    for (String path :
        new String[] {
          "accounts?kind=STUDENT&active=true",
          "enrollments",
          "events",
          "catalog/sections",
          "catalog/programs",
          "catalog/courses",
          "catalog/curricula",
          "summary?year=2026&semester=1",
          "plan/BSIT-2025",
          "catalog/sections/CS-1A",
          "workload/faculty?year=2026&semester=1"
        }) {
      call(get("/api/admin/" + path), "admin", "").andExpect(status().isOk());
      call(get("/api/admin/" + path), "student", "").andExpect(status().isForbidden());
    }
    call(get("/api/student/enrollments"), "student", "").andExpect(jsonPath("$.total").value(1));
    call(get("/api/faculty/classes/MTH101"), "faculty", "").andExpect(status().isNotFound());
    call(get("/api/faculty/classes/CS101"), "faculty", "").andExpect(jsonPath("$.total").value(2));
  }
}
