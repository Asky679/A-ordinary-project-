package com.careernav.service;

import com.careernav.domain.ApiModels.CandidateStoryView;
import com.careernav.domain.ApiModels.InterviewProjectEvidence;
import com.careernav.domain.ApiModels.JobInterviewBlueprint;
import com.careernav.domain.ApiModels.JobView;
import com.careernav.domain.ApiModels.ResumeView;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
public class LangGraphInterviewClient {
    private static final Logger log = LoggerFactory.getLogger(LangGraphInterviewClient.class);

    private final boolean enabled;
    private final String baseUrl;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public LangGraphInterviewClient(@Value("${app.langgraph.enabled:false}") boolean enabled,
                                    @Value("${app.langgraph.base-url:http://127.0.0.1:8001}") String baseUrl,
                                    ObjectMapper objectMapper) {
        this.enabled = enabled;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(10)).build();
    }

    public Map<String, Object> configuration() {
        return Map.of("enabled", enabled, "baseUrl", baseUrl, "available", available());
    }

    public boolean available() {
        if (!enabled) return false;
        try {
            JsonNode response = get("/health");
            return response != null && "ok".equalsIgnoreCase(response.path("status").asText(""));
        } catch (Exception exception) {
            log.warn("LangGraph agent unavailable: {}", exception.getMessage());
            return false;
        }
    }

    /** Full health payload for the administrator overview without exposing secrets. */
    @SuppressWarnings("unchecked")
    public Map<String, Object> health() {
        if (!enabled) {
            return Map.of("status", "disabled", "mode", "DISABLED");
        }
        try {
            JsonNode response = get("/health");
            return objectMapper.convertValue(response, Map.class);
        } catch (Exception exception) {
            log.warn("LangGraph agent health failed: {}", exception.getMessage());
            return Map.of("status", "down", "error", exception.getMessage());
        }
    }

    public AgentTurn start(Long sessionId, ResumeView resume, JobView job, String difficulty,
                            String interviewMode, InterviewProjectEvidence projectEvidence,
                            JobInterviewBlueprint jobBlueprint, List<CandidateStoryView> storyBank) {
        if (!enabled) return null;
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("sessionId", String.valueOf(sessionId));
            body.put("resume", resumeContext(resume));
            body.put("job", jobContext(job));
            body.put("difficulty", difficulty);
            body.put("interviewMode", interviewMode);
            body.put("projectEvidence", projectEvidence);
            body.put("jobBlueprint", jobBlueprint);
            body.put("storyBank", storyBank == null ? List.of() : storyBank.stream().map(this::storyContext).toList());
            return parse(post("/v1/interviews/start", body));
        } catch (Exception exception) {
            log.warn("LangGraph start failed: {}", exception.getMessage());
            return null;
        }
    }

    public AgentTurn answer(Long sessionId, String answer, ResumeView resume, JobView job,
                            String interviewMode, InterviewProjectEvidence projectEvidence,
                            JobInterviewBlueprint jobBlueprint, int expectedRound) {
        if (!enabled) return null;
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("answer", answer);
            body.put("expectedRound", expectedRound);
            body.put("interviewMode", interviewMode);
            body.put("resume", resumeContext(resume));
            body.put("job", jobContext(job));
            body.put("projectEvidence", projectEvidence);
            body.put("jobBlueprint", jobBlueprint);
            return parse(post("/v1/interviews/" + sessionId + "/answer", body));
        } catch (Exception exception) {
            log.warn("LangGraph answer failed: {}", exception.getMessage());
            return null;
        }
    }

    public boolean undo(Long sessionId, int expectedRound, boolean expectedDone) {
        if (!enabled) return false;
        try {
            JsonNode response = post("/v1/interviews/" + sessionId + "/undo",
                    Map.of("expectedRound", expectedRound, "expectedDone", expectedDone));
            return response != null && response.path("undone").asBoolean(false);
        } catch (Exception exception) {
            log.warn("LangGraph undo failed: {}", exception.getMessage());
            return false;
        }
    }

    private Map<String, Object> storyContext(CandidateStoryView story) {
        Map<String, Object> context = new LinkedHashMap<>();
        context.put("id", story.id());
        context.put("title", clip(story.title(), 120));
        context.put("projectName", clip(story.projectName(), 160));
        context.put("interviewMode", story.interviewMode());
        context.put("situation", clip(story.situation(), 500));
        context.put("task", clip(story.task(), 500));
        context.put("action", clip(story.action(), 1000));
        context.put("result", clip(story.result(), 500));
        context.put("reflection", clip(story.reflection(), 500));
        context.put("competencies", story.competencies());
        context.put("evidence", clip(story.evidence(), 600));
        context.put("confidence", story.confidence());
        context.put("usageCount", story.usageCount());
        context.put("sourceSessionIds", story.sourceSessionIds());
        List<String> gaps = new ArrayList<>();
        if (story.result() == null || story.result().isBlank()) gaps.add("结果");
        if (story.action() == null || story.action().isBlank()) gaps.add("个人行动");
        if (story.reflection() == null || story.reflection().isBlank()) gaps.add("反思");
        context.put("memoryGaps", gaps);
        return context;
    }

    private Map<String, Object> resumeContext(ResumeView resume) {
        Map<String, Object> context = new LinkedHashMap<>();
        context.put("targetRole", resume.targetRole());
        context.put("city", resume.city());
        context.put("education", resume.education());
        context.put("school", resume.school());
        context.put("major", resume.major());
        context.put("graduationYear", resume.graduationYear());
        context.put("skills", resume.skills());
        context.put("projects", resume.projects());
        context.put("experiences", resume.experiences());
        context.put("selfEvaluation", resume.selfEvaluation());
        return context;
    }

    private Map<String, Object> jobContext(JobView job) {
        Map<String, Object> context = new LinkedHashMap<>();
        context.put("title", job.title());
        context.put("company", job.company());
        context.put("city", job.city());
        context.put("salary", job.salary());
        context.put("education", job.education());
        context.put("experience", job.experience());
        context.put("skills", job.skills());
        context.put("description", job.description());
        context.put("jobDescription", job.jobDescription());
        context.put("jobRequirements", job.jobRequirements());
        context.put("contentOrigin", job.contentOrigin());
        context.put("source", job.source());
        return context;
    }
    private AgentTurn parse(JsonNode response) {
        if (response == null) return null;
        List<String> tools = new ArrayList<>();
        response.path("toolCalls").forEach(item -> tools.add(item.asText()));
        List<String> memory = new ArrayList<>();
        response.path("memory").forEach(item -> memory.add(item.asText()));
        List<String> route = new ArrayList<>();
        response.path("route").forEach(item -> route.add(item.asText()));
        List<Long> usedStoryIds = new ArrayList<>();
        response.path("usedStoryIds").forEach(item -> usedStoryIds.add(item.asLong(0)));
        return new AgentTurn(
                response.path("question").asText(""),
                response.path("score").isNumber() ? response.path("score").asInt() : null,
                response.path("feedback").asText(""),
                response.path("done").asBoolean(false),
                response.path("round").asInt(1),
                response.path("targetRounds").asInt(10),
                response.path("stage").asText(""),
                tools,
                memory,
                route,
                usedStoryIds
        );
    }

    private String clip(String value, int max) {
        if (value == null) return "";
        return value.length() <= max ? value : value.substring(0, max);
    }

    private JsonNode get(String path) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + path))
                .timeout(Duration.ofSeconds(10))
                .header("Accept", "application/json")
                .GET().build();
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() >= 300) throw new IllegalStateException("HTTP " + response.statusCode() + ": " + response.body());
        return objectMapper.readTree(response.body());
    }

    private JsonNode post(String path, Object body) throws Exception {
        String json = objectMapper.writeValueAsString(body);
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + path))
                .timeout(Duration.ofSeconds(90))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() >= 300) throw new IllegalStateException("HTTP " + response.statusCode() + ": " + response.body());
        return objectMapper.readTree(response.body());
    }

    public record AgentTurn(String question, Integer score, String feedback, boolean done,
                            int round, int targetRounds, String stage, List<String> toolCalls,
                            List<String> memory, List<String> route, List<Long> usedStoryIds) {}
}
