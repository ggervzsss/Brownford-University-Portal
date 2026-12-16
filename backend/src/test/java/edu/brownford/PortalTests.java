package edu.brownford;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import edu.brownford.grades.Grading;
import edu.brownford.records.Performance;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(
    properties = {
      "spring.datasource.url=${TEST_DB_URL:jdbc:h2:mem:tests;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE}",
      "portal.demo=true"
    })
@AutoConfigureMockMvc
@Transactional
class PortalTests {
  @Autowired MockMvc api;
  @Autowired Registry r;

  @Test
  void rolesAndPrivacy() throws Exception {
    api.perform(get("/api/me")).andExpect(status().isUnauthorized());
    api.perform(get("/api/me").with(user("student").roles("STUDENT")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.accounts").doesNotExist())
        .andExpect(jsonPath("$.password_hash").doesNotExist())
        .andExpect(content().string(not(containsString("Marco Reyes"))));
    api.perform(
            put("/api/admin/enrollments/S-26-00003/APPROVED")
                .with(csrf())
                .with(user("student").roles("STUDENT")))
        .andExpect(status().isForbidden());
    api.perform(put("/api/profile").with(user("student").roles("STUDENT")))
        .andExpect(status().isForbidden());
  }

  @Test
  void requestApproveGradeAndAdvance() throws Exception {
    api.perform(
            post("/api/student/enrollments")
                .with(csrf())
                .with(user("newstudent").roles("STUDENT"))
                .contentType("application/json")
                .content(
                    """
                    {"section":"CS-1A","offerings":["CS102","MTH101","GE101","CS101"]}
                    """))
        .andExpect(status().isOk());
    var id = r.one("select id from enrollments where student='newstudent'").get("id");
    api.perform(
            put("/api/admin/enrollments/" + id + "/APPROVED")
                .with(csrf())
                .with(user("admin").roles("ADMIN")))
        .andExpect(status().isOk());
    var reg =
        r.one("select id from registrations where enrollment=? and offering='CS102'", id).get("id");
    for (var row : r.rows("select id,offering from registrations where enrollment=?", id)) {
      String teacher =
          String.valueOf(row.get("offering")).startsWith("CS") ? "faculty" : "F-26-0002";
      int revision = 0;
      for (String state : new String[] {"DRAFT", "SUBMITTED", "PUBLISHED"}) {
        api.perform(
                put("/api/faculty/grades")
                    .with(csrf())
                    .with(user(teacher).roles("FACULTY"))
                    .contentType("application/json")
                    .content(
                        """
                        {"state":"%s","entries":[{"id":"%s","revision":%d,"midterm":"1.50","finals":"1.75"}]}
                        """
                            .formatted(state, row.get("id"), revision++)))
            .andExpect(status().isOk());
      }
    }
    assertThat(r.one("select result from registrations where id=?", reg).get("result"))
        .isEqualTo("1.63");
    assertThat(r.count("select count(*) from notices where recipient='newstudent'")).isEqualTo(6);
    api.perform(
            post("/api/student/enrollments")
                .with(csrf())
                .with(user("newstudent").roles("STUDENT"))
                .contentType("application/json")
                .content(
                    """
                    {"section":"CS-1A-2","offerings":["CS201"]}
                    """))
        .andExpect(status().isOk());
  }

  @Test
  void onlyAssignedFacultyCanGrade() throws Exception {
    api.perform(
            put("/api/faculty/grades")
                .with(csrf())
                .with(user("faculty").roles("FACULTY"))
                .contentType("application/json")
                .content(
                    """
                    {"state":"DRAFT","entries":[{"id":"studentMTH101","revision":0,"midterm":"1.50","finals":"1.75"}]}
                    """))
        .andExpect(status().isNotFound());
  }

  @Test
  void capacityIsRecheckedAtApproval() throws Exception {
    r.update("update sections set capacity=2 where id='CS-1A'");
    api.perform(
            put("/api/admin/enrollments/S-26-00003/APPROVED")
                .with(csrf())
                .with(user("admin").roles("ADMIN")))
        .andExpect(status().isConflict());
  }

  @Test
  void scheduleConflictsAreRejected() throws Exception {
    api.perform(
            put("/api/admin/catalog/offerings")
                .with(csrf())
                .with(user("admin").roles("ADMIN"))
                .contentType("application/json")
                .content(
                    """
                    {"id":"extra","section_id":"CS-1B","course":"CS101","faculty":"faculty","slots":[{"weekday":1,"starts":"09:45","ends":"11:00","room":"Lab 204"}]}
                    """))
        .andExpect(status().isConflict());
  }

  @Test
  void chronologicalEnrollment() throws Exception {
    api.perform(
            post("/api/student/enrollments")
                .with(csrf())
                .with(user("student").roles("STUDENT"))
                .contentType("application/json")
                .content(
                    """
                    {"section":"CS-1A-2","offerings":["CS201"]}
                    """))
        .andExpect(status().isConflict());
  }

  @Test
  void specialMarks() {
    assertThat(new Grading.Marks("INC", "2.00").result()).isEqualTo("INC");
    assertThat(new Grading.Marks("1.00", "DRP").result()).isEqualTo("DRP");
    assertThat(Performance.passed("INC")).isFalse();
    assertThat(Performance.passed("5.00")).isFalse();
  }

  @Test
  void extraMeetingsAreValidatedAgainstEveryOtherSlot() throws Exception {
    api.perform(
            put("/api/admin/catalog/offerings")
                .with(csrf())
                .with(user("admin").roles("ADMIN"))
                .contentType("application/json")
                .content(
                    """
                    {"section_id":"CS-1A","course":"CS101","faculty":"faculty","slots":[{"weekday":1,"starts":"09:00","ends":"10:00","room":"A"},{"weekday":4,"starts":"09:45","ends":"11:00","room":"Lab 204"}]}
                    """))
        .andExpect(status().isOk());
    api.perform(
            put("/api/admin/catalog/offerings")
                .with(csrf())
                .with(user("admin").roles("ADMIN"))
                .contentType("application/json")
                .content(
                    """
                    {"section_id":"CS-1A","course":"CS102","faculty":"faculty","slots":[{"weekday":4,"starts":"10:00","ends":"11:00","room":"Lab 204"}]}
                    """))
        .andExpect(status().isConflict());
  }

  @Test
  void passwordChangesExpireOldSessions() throws Exception {
    var login =
        api.perform(
                post("/api/login")
                    .with(csrf())
                    .param("username", "student")
                    .param("password", "Brownford!26"))
            .andExpect(status().isNoContent())
            .andReturn();
    var session = (org.springframework.mock.web.MockHttpSession) login.getRequest().getSession();
    api.perform(
            put("/api/password")
                .session(session)
                .with(csrf())
                .contentType("application/json")
                .content(
                    """
                    {"current":"Brownford!26","password":"a-new-password"}
                    """))
        .andExpect(status().isOk());
    api.perform(get("/api/me").session(session)).andExpect(status().isUnauthorized());
  }
}
