package edu.brownford;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(
    properties = {
      "spring.datasource.url=${TEST_DB_URL:jdbc:h2:mem:tests;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE}",
      "portal.demo=true"
    })
@AutoConfigureMockMvc
class TransactionTests {
  @Autowired Registry r;
  @Autowired MockMvc api;

  @Test
  void independentBatchThenCompetingApprovals() throws Exception {
    try {
      api.perform(
              post("/api/admin/batch")
                  .with(csrf())
                  .with(user("admin").roles("ADMIN"))
                  .contentType("application/json")
                  .content(
                      """
                      {"students":["missing","newstudent","student"],"approve":false,"request":{"section":"CS-1A","offerings":["CS101","CS102","MTH101","GE101"]}}
                      """))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$[0].success").value(false))
          .andExpect(jsonPath("$[1].success").value(true))
          .andExpect(jsonPath("$[2].success").value(false));
      String key =
          (String)
              r.one(
                      "select id from enrollments where student='newstudent' and"
                          + " requested_by='admin'")
                  .get("id");
      assertThat(r.count("select count(*) from events where actor='admin' and record_id=?", key))
          .isEqualTo(1);
      r.update("update sections set capacity=3 where id='CS-1A'");
      var latch = new CountDownLatch(1);
      try (var pool = Executors.newFixedThreadPool(2)) {
        var a = pool.submit(() -> approve(key, latch));
        var b = pool.submit(() -> approve("S-26-00003", latch));
        latch.countDown();
        assertThat(java.util.List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS)))
            .containsExactlyInAnyOrder(200, 409);
      }
      assertThat(
              r.count(
                  "select count(*) from enrollments where status='APPROVED' and"
                      + " section_id='CS-1A'"))
          .isEqualTo(3);
    } finally {
      r.update("update sections set capacity=32 where id='CS-1A'");
      r.update("update enrollments set status='PENDING' where id='S-26-00003'");
      r.update(
          "delete from registrations where enrollment in (select id from enrollments where"
              + " student='newstudent')");
      r.update("delete from enrollments where student='newstudent'");
      r.update("delete from notices where recipient='newstudent'");
    }
  }

  int approve(String key, CountDownLatch latch) throws Exception {
    latch.await();
    return api.perform(
            put("/api/admin/enrollments/" + key + "/APPROVED")
                .with(csrf())
                .with(user("admin").roles("ADMIN")))
        .andReturn()
        .getResponse()
        .getStatus();
  }
}
