package com.careernav.service;

import com.careernav.config.AppProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.lang.management.ManagementFactory;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class AdminSystemOverviewService {
    private static final Logger log = LoggerFactory.getLogger(AdminSystemOverviewService.class);
    private static final long CACHE_MILLIS = 10_000;

    private final JdbcTemplate jdbc;
    private final QdrantClient qdrant;
    private final LangGraphInterviewClient agent;
    private final AppProperties properties;
    private final String interviewEmbeddingBaseUrl;
    private final String interviewCollection;
    private final HttpClient httpClient;
    private final Instant startedAt = Instant.now();

    private volatile Map<String, Object> cached;
    private volatile long cachedAt;

    public AdminSystemOverviewService(JdbcTemplate jdbc, QdrantClient qdrant,
                                      LangGraphInterviewClient agent, AppProperties properties,
                                      @Value("${app.interview-embedding.base-url:http://127.0.0.1:5002}") String interviewEmbeddingBaseUrl,
                                      @Value("${app.interview-embedding.collection:careernav_interview_questions}") String interviewCollection) {
        this.jdbc = jdbc;
        this.qdrant = qdrant;
        this.agent = agent;
        this.properties = properties;
        this.interviewEmbeddingBaseUrl = interviewEmbeddingBaseUrl;
        this.interviewCollection = interviewCollection;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .build();
    }

    public synchronized Map<String, Object> overview() {
        long now = System.currentTimeMillis();
        if (cached != null && now - cachedAt < CACHE_MILLIS) return cached;

        List<String> warnings = new ArrayList<>();
        Map<String, Object> database = databaseStatus(warnings);
        Map<String, Object> agentStatus = agentStatus(warnings);
        Map<String, Object> qdrantStatus = qdrantStatus(warnings);
        Map<String, Object> jobEmbedding = embeddingStatus(
                "岗位向量生成", properties.getEmbedding().getBaseUrl(), warnings);
        Map<String, Object> interviewEmbedding = embeddingStatus(
                "面试题向量生成", interviewEmbeddingBaseUrl, warnings);

        boolean databaseUp = up(database);
        boolean agentUp = up(agentStatus);
        boolean vectorUp = up(qdrantStatus) && up(jobEmbedding) && up(interviewEmbedding);
        String overall = !databaseUp ? "DOWN" : (agentUp && vectorUp ? "UP" : "DEGRADED");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("generatedAt", Instant.now().toString());
        result.put("overallStatus", overall);
        result.put("app", appStatus());
        result.put("database", database);
        result.put("agent", agentStatus);
        result.put("qdrant", qdrantStatus);
        result.put("jobEmbedding", jobEmbedding);
        result.put("interviewEmbedding", interviewEmbedding);
        result.put("data", dataStats());
        result.put("dataKinds", dataKinds());
        result.put("accounts", accountRows(warnings));
        result.put("warnings", warnings);
        cached = result;
        cachedAt = now;
        return result;
    }

    private Map<String, Object> appStatus() {
        long uptime = Duration.between(startedAt, Instant.now()).toSeconds();
        Map<String, Object> result = baseStatus("主应用", "UP", 0, "Spring Boot 正常运行");
        result.put("version", "1.0.0");
        result.put("javaVersion", System.getProperty("java.version", "unknown"));
        result.put("uptimeSeconds", uptime);
        result.put("uptime", durationLabel(uptime));
        return result;
    }

    private Map<String, Object> databaseStatus(List<String> warnings) {
        long started = System.nanoTime();
        try {
            Map<String, Object> row = jdbc.queryForMap("""
                    SELECT current_database() AS database_name,
                           current_setting('server_version') AS server_version,
                           pg_database_size(current_database()) AS size_bytes
                    """);
            long latency = elapsedMs(started);
            String version = String.valueOf(row.get("server_version"));
            long sizeBytes = ((Number) row.get("size_bytes")).longValue();
            Map<String, Object> result = baseStatus("PostgreSQL", "UP", latency,
                    "数据库 " + row.get("database_name") + " · " + version);
            result.put("version", version);
            result.put("database", row.get("database_name"));
            result.put("sizeBytes", sizeBytes);
            result.put("sizeMB", round1(sizeBytes / 1024.0 / 1024.0));
            return result;
        } catch (Exception exception) {
            warnings.add("数据库不可用：" + exception.getMessage());
            return baseStatus("PostgreSQL", "DOWN", elapsedMs(started), exception.getMessage());
        }
    }

    private Map<String, Object> agentStatus(List<String> warnings) {
        long started = System.nanoTime();
        Map<String, Object> health = agent.health();
        long latency = elapsedMs(started);
        String status = "ok".equalsIgnoreCase(String.valueOf(health.get("status"))) ? "UP" : "DOWN";
        String mode = String.valueOf(health.getOrDefault("mode", "unknown"));
        String backend = String.valueOf(health.getOrDefault("stateBackend", "unknown"));
        Map<String, Object> result = baseStatus("LangGraph 面试 Agent", status, latency,
                "模式 " + mode + " · 状态存储 " + backend);
        result.put("mode", mode);
        result.put("model", health.getOrDefault("model", "unknown"));
        result.put("stateBackend", backend);
        result.put("tools", health.getOrDefault("tools", List.of()));
        result.put("jobAgent", health.getOrDefault("jobAgent", Map.of()));
        result.put("diagnosisAgent", health.getOrDefault("diagnosisAgent", Map.of()));
        result.put("matchAgent", health.getOrDefault("matchAgent", Map.of()));
        if (!"UP".equals(status)) warnings.add("面试 Agent 不可用：" + health.getOrDefault("error", "未返回正常状态"));
        return result;
    }

    private Map<String, Object> qdrantStatus(List<String> warnings) {
        long started = System.nanoTime();
        try {
            boolean available = qdrant.available();
            String version = qdrant.version();
            long jobs = qdrant.collectionExists(properties.getQdrant().getCollection())
                    ? qdrant.count(properties.getQdrant().getCollection()) : 0;
            long questions = qdrant.collectionExists(interviewCollection)
                    ? qdrant.count(interviewCollection) : 0;
            String status = available ? (jobs > 0 && questions > 0 ? "UP" : "DEGRADED") : "DOWN";
            Map<String, Object> result = baseStatus("Qdrant 向量库", status, elapsedMs(started),
                    "岗位向量 " + jobs + " · 面试题向量 " + questions);
            result.put("version", version);
            result.put("jobCollection", properties.getQdrant().getCollection());
            result.put("jobVectors", jobs);
            result.put("interviewCollection", interviewCollection);
            result.put("interviewVectors", questions);
            if (!"UP".equals(status)) warnings.add("Qdrant 或向量集合未完全就绪");
            return result;
        } catch (Exception exception) {
            warnings.add("Qdrant 检查失败：" + exception.getMessage());
            return baseStatus("Qdrant 向量库", "DOWN", elapsedMs(started), exception.getMessage());
        }
    }

    private Map<String, Object> embeddingStatus(String name, String baseUrl, List<String> warnings) {
        long started = System.nanoTime();
        try {
            String healthUrl = healthUrl(baseUrl);
            HttpRequest request = HttpRequest.newBuilder(URI.create(healthUrl))
                    .timeout(Duration.ofSeconds(3))
                    .header("Accept", "application/json")
                    .GET().build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            boolean ok = response.statusCode() >= 200 && response.statusCode() < 300
                    && response.body().toLowerCase(Locale.ROOT).contains("\"status\"")
                    && response.body().toLowerCase(Locale.ROOT).contains("ok");
            Map<String, Object> result = baseStatus(name, ok ? "UP" : "DOWN", elapsedMs(started),
                    ok ? healthUrl : "HTTP " + response.statusCode());
            result.put("endpoint", healthUrl);
            if (!ok) warnings.add(name + "未正常响应");
            return result;
        } catch (Exception exception) {
            warnings.add(name + "不可用：" + exception.getMessage());
            return baseStatus(name, "DOWN", elapsedMs(started), exception.getMessage());
        }
    }

    private Map<String, Object> dataStats() {
        Map<String, Object> result = new LinkedHashMap<>();
        try {
            Map<String, Object> row = jdbc.queryForMap("""
                    SELECT
                      (SELECT count(*) FROM app_users) AS users,
                      (SELECT count(*) FROM app_users WHERE role='ADMIN') AS admins,
                      (SELECT count(*) FROM app_users WHERE role='STUDENT') AS students,
                      (SELECT count(*) FROM app_users WHERE role='DEMO') AS demo_users,
                      (SELECT count(*) FROM jobs) AS jobs_total,
                      (SELECT count(*) FROM jobs WHERE status='ACTIVE') AS jobs_active,
                      (SELECT count(*) FROM resumes) AS resumes,
                      (SELECT count(*) FROM interview_sessions) AS interviews,
                      (SELECT count(*) FROM interview_sessions WHERE status='COMPLETED') AS interviews_completed,
                      (SELECT count(*) FROM interview_sessions WHERE status='IN_PROGRESS') AS interviews_in_progress,
                      (SELECT count(*) FROM diagnosis_reports) AS diagnoses,
                      (SELECT count(*) FROM candidate_stories WHERE deleted_at IS NULL) AS stories
                    """);
            result.putAll(row);
            result.put("jobsActive", row.get("jobs_active"));
            result.put("agent_states", optionalCount("langgraph_interview_states"));
        } catch (Exception exception) {
            log.warn("Admin overview data counts failed: {}", exception.getMessage());
        }
        return result;
    }


    private List<Map<String, Object>> accountRows(List<String> warnings) {
        try {
            List<Map<String, Object>> rows = jdbc.queryForList("""
                    SELECT u.id, u.username, COALESCE(u.display_name, '') AS display_name,
                           u.email, u.role, COALESCE(u.enabled, true) AS enabled,
                           u.created_at, u.last_login_at,
                           (SELECT count(*) FROM resumes r WHERE r.user_id = u.id) AS resumes,
                           (SELECT count(*) FROM interview_sessions s
                              WHERE s.user_id = u.id AND s.deleted_at IS NULL) AS interviews,
                           (SELECT count(*) FROM interview_sessions s
                              WHERE s.user_id = u.id AND s.status = 'COMPLETED' AND s.deleted_at IS NULL) AS interviews_completed,
                           (SELECT count(*) FROM diagnosis_reports d WHERE d.user_id = u.id) AS diagnoses,
                           (SELECT count(*) FROM candidate_stories c
                              WHERE c.user_id = u.id AND c.deleted_at IS NULL) AS stories
                    FROM app_users u
                    ORDER BY CASE u.role WHEN 'ADMIN' THEN 1 WHEN 'DEMO' THEN 2 ELSE 3 END,
                             u.created_at DESC, u.id ASC
                    """);
            List<Map<String, Object>> accounts = new ArrayList<>();
            for (Map<String, Object> row : rows) {
                Map<String, Object> account = new LinkedHashMap<>();
                account.put("id", row.get("id"));
                account.put("username", row.get("username"));
                account.put("displayName", row.get("display_name"));
                account.put("email", row.get("email"));
                account.put("role", row.get("role"));
                account.put("enabled", row.get("enabled"));
                account.put("createdAt", row.get("created_at"));
                account.put("lastLoginAt", row.get("last_login_at"));
                account.put("resumes", row.get("resumes"));
                account.put("interviews", row.get("interviews"));
                account.put("interviewsCompleted", row.get("interviews_completed"));
                account.put("diagnoses", row.get("diagnoses"));
                account.put("stories", row.get("stories"));
                accounts.add(account);
            }
            return accounts;
        } catch (Exception exception) {
            log.warn("Admin overview account rows failed: {}", exception.getMessage());
            warnings.add("账号明细暂时无法读取：" + exception.getMessage());
            return List.of();
        }
    }

    private long optionalCount(String table) {
        try {
            Boolean exists = jdbc.queryForObject("SELECT to_regclass(?) IS NOT NULL", Boolean.class, "public." + table);
            if (!Boolean.TRUE.equals(exists)) return 0;
            Long count = jdbc.queryForObject("SELECT count(*) FROM " + table, Long.class);
            return count == null ? 0 : count;
        } catch (Exception exception) {
            log.warn("Optional table count failed for {}: {}", table, exception.getMessage());
            return 0;
        }
    }

    private Map<String, Long> dataKinds() {
        Map<String, Long> result = new LinkedHashMap<>();
        try {
            List<Map<String, Object>> rows = jdbc.queryForList("""
                    SELECT kind, sum(total) AS total FROM (
                      SELECT COALESCE(data_kind,'LEGACY') AS kind, count(*) AS total FROM resumes GROUP BY 1
                      UNION ALL
                      SELECT COALESCE(data_kind,'LEGACY') AS kind, count(*) AS total FROM interview_sessions GROUP BY 1
                      UNION ALL
                      SELECT COALESCE(data_kind,'LEGACY') AS kind, count(*) AS total FROM diagnosis_reports GROUP BY 1
                      UNION ALL
                      SELECT COALESCE(data_kind,'LEGACY') AS kind, count(*) AS total FROM candidate_stories GROUP BY 1
                    ) grouped GROUP BY kind ORDER BY kind
                    """);
            for (Map<String, Object> row : rows) {
                result.put(String.valueOf(row.get("kind")),
                        ((Number) row.get("total")).longValue());
            }
        } catch (Exception exception) {
            log.warn("Admin overview data kind counts failed: {}", exception.getMessage());
        }
        return result;
    }

    private Map<String, Object> baseStatus(String name, String status, long latencyMs, String detail) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("name", name);
        result.put("status", status);
        result.put("latencyMs", latencyMs);
        result.put("detail", detail == null ? "" : detail);
        return result;
    }

    private boolean up(Map<String, Object> status) { return "UP".equals(status.get("status")); }
    private long elapsedMs(long started) { return Duration.ofNanos(System.nanoTime() - started).toMillis(); }
    private double round1(double value) { return Math.round(value * 10.0) / 10.0; }
    private String healthUrl(String baseUrl) {
        String base = baseUrl == null ? "" : baseUrl.replaceAll("/+$", "");
        if (base.endsWith("/v1")) base = base.substring(0, base.length() - 3);
        return base + "/health";
    }
    private String durationLabel(long seconds) {
        long days = seconds / 86400;
        long hours = (seconds % 86400) / 3600;
        long minutes = (seconds % 3600) / 60;
        if (days > 0) return days + "天 " + hours + "小时";
        if (hours > 0) return hours + "小时 " + minutes + "分钟";
        return Math.max(1, minutes) + "分钟";
    }
}
