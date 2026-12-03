package com.careernav.service;

import com.careernav.auth.AuthContext;
import com.careernav.common.BusinessException;
import com.careernav.domain.ApiModels.CandidateStoryView;
import com.careernav.domain.ApiModels.InterviewMessage;
import com.careernav.domain.ApiModels.InterviewProjectEvidence;
import com.careernav.domain.ApiModels.JobView;
import com.careernav.domain.ApiModels.ResumeView;
import com.careernav.entity.CandidateStoryEntity;
import com.careernav.entity.InterviewSessionEntity;
import com.careernav.repository.CandidateStoryRepository;
import com.careernav.repository.InterviewSessionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/** 跨场次候选人故事库：保存、去重、复用和补建 STAR+R 故事。 */
@Service
public class CandidateStoryService {
    private static final int MAX_STORIES_PER_SESSION = 3;
    private static final int MAX_AGENT_STORIES = 5;

    private final CandidateStoryRepository repository;
    private final InterviewSessionRepository interviewRepository;
    private final JsonCodec jsonCodec;
    private final AgentModelClient model;

    public CandidateStoryService(CandidateStoryRepository repository,
                                 InterviewSessionRepository interviewRepository,
                                 JsonCodec jsonCodec,
                                 AgentModelClient model) {
        this.repository = repository;
        this.interviewRepository = interviewRepository;
        this.jsonCodec = jsonCodec;
        this.model = model;
    }

    @Transactional(readOnly = true)
    public List<CandidateStoryView> list(Long resumeId) {
        if (resumeId == null) return List.of();
        return activeStories(resumeId).stream().map(this::view).toList();
    }

    /** 按岗位、技能和故事质量选出最多 5 条相关故事；只有真正被 Agent 使用时才累计次数。 */
    @Transactional(readOnly = true)
    public List<CandidateStoryView> loadForInterview(ResumeView resume, JobView job) {
        if (resume == null || resume.id() == null) return List.of();
        List<CandidateStoryEntity> stories = activeStories(resume.id());
        if (stories.isEmpty()) return List.of();
        return rankStories(resume, job, stories).stream()
                .limit(MAX_AGENT_STORIES)
                .map(this::view)
                .toList();
    }

    /** 由 Agent 返回的 usedStoryIds 触发，确保使用次数与实际引用一致。 */
    @Transactional
    public void markUsedStories(Long resumeId, List<Long> storyIds) {
        if (resumeId == null || storyIds == null || storyIds.isEmpty()) return;
        LocalDateTime now = LocalDateTime.now();
        for (Long id : storyIds.stream().filter(Objects::nonNull).distinct().toList()) {
            CandidateStoryEntity story = ownedStory(id);
            if (!Objects.equals(story.getResumeId(), resumeId) || story.getDeletedAt() != null) continue;
            story.setUsageCount((story.getUsageCount() == null ? 0 : story.getUsageCount()) + 1);
            story.setLastUsedAt(now);
            repository.save(story);
        }
    }

    /** 面试完成后自动提取故事；同一场面试只处理一次。 */
    @Transactional
    public void ingestCompletedSession(InterviewSessionEntity session, ResumeView resume, JobView job,
                                       List<InterviewMessage> messages) {
        if (session == null || session.getId() == null || messages == null || messages.isEmpty()) return;
        if (repository.existsBySourceSessionIdAndDeletedAtIsNull(session.getId())) return;
        List<StoryDraft> drafts = extract(session, resume, job, messages);
        persistDrafts(session, drafts);
    }

    /** 从历史已完成面试补建故事库，用于接入前的旧数据。 */
    @Transactional
    public List<CandidateStoryView> rebuildFromHistory(Long resumeId, int limit) {
        if (resumeId == null) throw new BusinessException("请选择简历");
        int max = Math.max(1, Math.min(limit <= 0 ? 6 : limit, 20));
        int processed = 0;
        Long userId = AuthContext.userIdOrNull();
        List<InterviewSessionEntity> sessions = userId == null || AuthContext.isAdmin()
                ? interviewRepository.findByResumeIdAndStatusAndDeletedAtIsNullOrderByUpdatedAtDesc(resumeId, "COMPLETED")
                : interviewRepository.findByUserIdAndResumeIdAndStatusAndDeletedAtIsNullOrderByUpdatedAtDesc(
                        userId, resumeId, "COMPLETED");
        for (InterviewSessionEntity session : sessions) {
            if (processed >= max) break;
            if (repository.existsBySourceSessionIdAndDeletedAtIsNull(session.getId())) continue;
            List<InterviewMessage> messages = jsonCodec.readList(session.getMessagesJson(), InterviewMessage.class);
            if (messages.isEmpty()) continue;
            List<StoryDraft> drafts = extract(session, null, null, messages);
            persistDrafts(session, drafts);
            processed++;
        }
        return list(resumeId);
    }

    /** 只整理用户明确选择的已完成面试。 */
    @Transactional
    public List<CandidateStoryView> rebuildFromSessions(Long resumeId, List<Long> sessionIds) {
        if (resumeId == null) throw new BusinessException("请选择简历");
        if (sessionIds == null || sessionIds.isEmpty()) return list(resumeId);
        for (Long sessionId : new LinkedHashSet<>(sessionIds)) {
            if (sessionId == null) continue;
            InterviewSessionEntity session = interviewRepository.findById(sessionId)
                    .orElseThrow(() -> new BusinessException("面试记录不存在：" + sessionId));
            if (!AuthContext.canAccess(session.getUserId())) throw new BusinessException("无权使用这条面试记录");
            if (!resumeId.equals(session.getResumeId())) {
                throw new BusinessException("面试记录不属于当前简历：" + sessionId);
            }
            if (!"COMPLETED".equals(session.getStatus())) {
                throw new BusinessException("只能从已完成面试中整理故事：" + sessionId);
            }
            if (repository.existsBySourceSessionIdAndDeletedAtIsNull(sessionId)) continue;
            List<InterviewMessage> messages = jsonCodec.readList(session.getMessagesJson(), InterviewMessage.class);
            if (messages.isEmpty()) continue;
            persistDrafts(session, extract(session, null, null, messages));
        }
        return list(resumeId);
    }
    @Transactional
    public int removeForSession(Long sessionId) {
        List<CandidateStoryEntity> stories = repository.findBySourceSessionId(sessionId);
        LocalDateTime now = LocalDateTime.now();
        int removed = 0;
        for (CandidateStoryEntity story : stories) {
            if (story.getDeletedAt() != null) continue;
            story.setDeletedAt(now);
            story.setUpdatedAt(now);
            removed++;
        }
        repository.saveAll(stories);
        return removed;
    }

    @Transactional
    public void delete(Long id) {
        CandidateStoryEntity story = ownedStory(id);
        if (story.getDeletedAt() == null) {
            story.setDeletedAt(LocalDateTime.now());
            repository.save(story);
        }
    }

    @Transactional(readOnly = true)
    public List<CandidateStoryView> trash(Long resumeId) {
        if (resumeId == null) return List.of();
        Long userId = AuthContext.userIdOrNull();
        List<CandidateStoryEntity> stories = userId == null || AuthContext.isAdmin()
                ? repository.findByResumeIdAndDeletedAtIsNotNullOrderByDeletedAtDesc(resumeId)
                : repository.findByUserIdAndResumeIdAndDeletedAtIsNotNullOrderByDeletedAtDesc(userId, resumeId);
        return stories.stream().map(this::view).toList();
    }

    @Transactional
    public void restore(Long id) {
        CandidateStoryEntity story = ownedStory(id);
        story.setDeletedAt(null);
        repository.save(story);
    }

    @Transactional
    public void permanentDelete(Long id) {
        CandidateStoryEntity story = ownedStory(id);
        repository.delete(story);
    }

    @Transactional
    public int clear(Long resumeId) {
        if (resumeId == null) return 0;
        List<CandidateStoryEntity> stories = activeStories(resumeId);
        LocalDateTime now = LocalDateTime.now();
        for (CandidateStoryEntity story : stories) story.setDeletedAt(now);
        repository.saveAll(stories);
        return stories.size();
    }

    @Transactional
    public int emptyTrash(Long resumeId) {
        if (resumeId == null) return 0;
        Long userId = AuthContext.userIdOrNull();
        List<CandidateStoryEntity> stories = userId == null || AuthContext.isAdmin()
                ? repository.findByResumeIdAndDeletedAtIsNotNullOrderByDeletedAtDesc(resumeId)
                : repository.findByUserIdAndResumeIdAndDeletedAtIsNotNullOrderByDeletedAtDesc(userId, resumeId);
        repository.deleteAll(stories);
        return stories.size();
    }


    private List<StoryDraft> extract(InterviewSessionEntity session, ResumeView resume, JobView job,
                                     List<InterviewMessage> messages) {
        String transcript = messages.stream()
                .filter(message -> message != null && "user".equals(message.role()))
                .map(InterviewMessage::content)
                .filter(value -> value != null && !value.isBlank())
                .reduce((left, right) -> left + "\n\n" + right)
                .orElse("");
        if (transcript.isBlank()) return List.of();
        InterviewProjectEvidence evidence = jsonCodec.read(
                session.getProjectEvidenceJson(), InterviewProjectEvidence.class);
        String qaTranscript = questionAnswerTranscript(messages);
        String prompt = """
                你是面试资料整理器。请从候选人的真实回答中提炼 1 到 3 个相互独立的 STAR+R 故事。
                只使用候选人亲口说过的事实，不得编造项目、数字、职责、结果或反思。
                每条故事只能讲一个事件；不要把多轮回答合并成一条故事，不要把整段面试复制进 action。
                如果缺失某一部分，该字段返回空字符串，不要猜测。
                每个字段尽量控制在 500 字以内，action 不超过 1200 字；evidence 只摘录最能证明该故事的 1 到 2 句原话。
                如果同一场面试包含多个事件，请拆成多条故事。

                目标岗位：%s
                面试类型：%s
                项目证据卡：%s
                候选人技能：%s
                按轮次整理的回答：
                <<<%s>>>

                返回 JSON：
                {"stories":[{"title":"不超过30字且能区分事件的故事标题","projectName":"项目名","situation":"背景/情境","task":"任务或目标","action":"候选人个人行动，只写一个事件","result":"可验证结果","reflection":"反思或改进","competencies":["能力标签"],"evidence":"对应候选人原话的简短摘录","confidence":0到100}]}
                最多返回 %d 个故事；不要输出 Markdown。
                """.formatted(
                job == null ? safe(session.getJobTitle()) : safe(job.title()),
                safe(session.getInterviewMode()).isBlank() ? "技术面" : session.getInterviewMode(),
                evidenceText(evidence),
                resume == null ? "未提供" : String.join("、", resume.skills()),
                clip(qaTranscript, 9000),
                MAX_STORIES_PER_SESSION);
        StoryBatch batch = model == null || !model.available() ? null : model.generateJson(prompt, StoryBatch.class);
        if (batch != null && batch.stories() != null) {
            List<StoryDraft> drafts = batch.stories().stream()
                    .filter(Objects::nonNull)
                    .filter(item -> validDraft(item, transcript))
                    .map(this::sanitizeDraft)
                    .distinct()
                    .limit(MAX_STORIES_PER_SESSION)
                    .toList();
            if (!drafts.isEmpty()) return drafts;
        }
        return fallbackDrafts(evidence, session, messages);
    }

    private List<StoryDraft> fallbackDrafts(InterviewProjectEvidence evidence, InterviewSessionEntity session,
                                            List<InterviewMessage> messages) {
        String project = evidence == null ? "" : safe(evidence.projectName());
        if (project.isBlank()) project = safe(session.getJobTitle()) + "项目";
        List<AnswerPair> selected = answerPairs(messages).stream()
                .sorted(Comparator.comparingInt(AnswerPair::weight).reversed())
                .limit(MAX_STORIES_PER_SESSION)
                .sorted(Comparator.comparingInt(AnswerPair::index))
                .toList();
        if (selected.isEmpty()) return List.of();
        List<StoryDraft> drafts = new ArrayList<>();
        for (AnswerPair pair : selected) {
            String topic = storyTopic(pair.question());
            String title = project + " · " + topic;
            String result = extractSentence(pair.answer(), "完成", "实现", "解决", "验证", "通过", "提升", "降低", "最终");
            String reflection = extractSentence(pair.answer(), "后来", "改进", "复盘", "学习", "反思", "优化");
            int confidence = 45 + (result.isBlank() ? 0 : 15) + (reflection.isBlank() ? 0 : 10);
            drafts.add(new StoryDraft(
                    clip(title, 60), clip(project, 100),
                    clip("在“" + project + "”相关面试中，面试官追问了一个具体事件。", 500),
                    clip(pair.question(), 500),
                    clip(pair.answer(), 900),
                    clip(result, 260), clip(reflection, 260),
                    inferCompetencies(pair.answer()), clip(pair.answer(), 500),
                    clamp(confidence, 0, 100)));
        }
        return drafts;
    }

    private List<AnswerPair> answerPairs(List<InterviewMessage> messages) {
        List<AnswerPair> pairs = new ArrayList<>();
        String question = "";
        int index = 0;
        for (InterviewMessage message : messages) {
            if (message == null) continue;
            if ("assistant".equals(message.role()) && message.content() != null) {
                question = message.content();
                continue;
            }
            if (!"user".equals(message.role()) || message.content() == null || message.content().isBlank()) continue;
            String answer = message.content().trim();
            int weight = Math.min(answer.length(), 800);
            if (question.matches("(?s).*(团队|协作|冲突|失败|返工|项目|接口|数据库|故障|测试|负责).*")) weight += 240;
            if (message.score() != null) weight += Math.max(0, message.score()) * 4;
            pairs.add(new AnswerPair(index++, clip(question, 500), answer, weight));
            question = "";
        }
        return pairs;
    }

    private String questionAnswerTranscript(List<InterviewMessage> messages) {
        StringBuilder result = new StringBuilder();
        String question = "";
        int round = 0;
        for (InterviewMessage message : messages) {
            if (message == null) continue;
            if ("assistant".equals(message.role()) && message.content() != null
                    && !message.content().isBlank()) {
                question = message.content();
                continue;
            }
            if (!"user".equals(message.role()) || message.content() == null || message.content().isBlank()) continue;
            round++;
            result.append("第").append(round).append("轮问题：").append(clip(question, 500)).append('\n');
            result.append("候选人回答：").append(clip(message.content(), 1600)).append('\n');
            if (message.feedback() != null && !message.feedback().isBlank()) {
                result.append("本轮反馈：").append(clip(message.feedback(), 400)).append('\n');
            }
            result.append('\n');
            question = "";
        }
        return result.toString();
    }

    private StoryDraft sanitizeDraft(StoryDraft draft) {
        String project = clip(safe(draft.projectName()), 100);
        String title = clip(safe(draft.title()), 60);
        if (title.isBlank() || "面试故事".equals(title)) {
            title = project.isBlank() ? "面试经历" : project + " · 项目经历";
        }
        List<String> competencies = draft.competencies() == null || draft.competencies().isEmpty()
                ? inferCompetencies(safe(draft.action()))
                : draft.competencies().stream().filter(Objects::nonNull)
                .map(value -> clip(value, 40)).distinct().limit(12).toList();
        int confidence = draft.confidence() == null ? estimateConfidence(draft) : clamp(draft.confidence(), 0, 100);
        return new StoryDraft(
                title, project,
                clip(safe(draft.situation()), 500),
                clip(safe(draft.task()), 500),
                clip(safe(draft.action()), 1200),
                clip(safe(draft.result()), 500),
                clip(safe(draft.reflection()), 500),
                competencies,
                clip(safe(draft.evidence()), 700),
                confidence);
    }

    private boolean validDraft(StoryDraft draft, String transcript) {
        if (draft == null || draft.action() == null || draft.action().isBlank()) return false;
        String action = safe(draft.action()).trim();
        if (action.length() < 20 || action.length() > 1500) return false;
        if (!transcript.isBlank() && normalize(action).equals(normalize(transcript))) return false;
        String title = safe(draft.title()).trim();
        return !title.isBlank() && !"面试故事".equals(title);
    }

    private int estimateConfidence(StoryDraft draft) {
        int score = 35;
        if (!safe(draft.situation()).isBlank()) score += 10;
        if (!safe(draft.task()).isBlank()) score += 10;
        if (!safe(draft.action()).isBlank()) score += 20;
        if (!safe(draft.result()).isBlank()) score += 15;
        if (!safe(draft.reflection()).isBlank()) score += 10;
        return clamp(score, 0, 100);
    }

    private String storyTopic(String question) {
        String value = safe(question);
        if (value.matches("(?s).*(团队|协作|冲突|队友).*")) return "团队协作";
        if (value.matches("(?s).*(失败|返工|判断错误).*")) return "失败与复盘";
        if (value.matches("(?s).*(answers|Controller).*(数据库|写入|事务).*")) return "回答提交链路";
        if (value.matches("(?s).*(数据库|写入|事务|持久化|表).*")) return "数据库与事务";
        if (value.matches("(?s).*(接口|Controller|请求|返回|参数).*")) return "接口设计";
        if (value.matches("(?s).*(测试|验证|核对|一致性).*")) return "测试与验证";
        String topic = value.replaceAll("[？?。；;\\s]+$", "");
        return clip(topic.isBlank() ? "面试经历" : topic, 18);
    }

    private String extractSentence(String text, String... keywords) {
        for (String sentence : safe(text).split("[。；;\n]+")) {
            String value = sentence.trim();
            if (value.isBlank()) continue;
            for (String keyword : keywords) {
                if (value.contains(keyword)) return clip(value, 300);
            }
        }
        return "";
    }

    private void persistDrafts(InterviewSessionEntity session, List<StoryDraft> drafts) {
        LocalDateTime now = LocalDateTime.now();
        for (StoryDraft draft : drafts) {
            if (draft == null) continue;
            draft = sanitizeDraft(draft);
            String title = first(draft.title(), "面试故事");
            String project = first(draft.projectName(), "");
            String action = clip(safe(draft.action()), 1200);
            String fingerprint = fingerprint(session.getResumeId(), project, title, action);
            Long userId = session.getUserId();
            Optional<CandidateStoryEntity> existing = userId == null
                    ? repository.findFirstByResumeIdAndFingerprintAndDeletedAtIsNull(session.getResumeId(), fingerprint)
                    : repository.findFirstByUserIdAndResumeIdAndFingerprintAndDeletedAtIsNull(
                            userId, session.getResumeId(), fingerprint);
            CandidateStoryEntity story = existing.orElseGet(CandidateStoryEntity::new);
            story.setUserId(userId);
            story.setDataKind(session.getDataKind());
            story.setResumeId(session.getResumeId());
            story.setJobId(session.getJobId());
            List<Long> sourceIds = sourceSessionIds(story);
            if (!sourceIds.contains(session.getId())) sourceIds.add(session.getId());
            story.setSourceSessionIdsJson(jsonCodec.write(sourceIds));
            story.setSourceSessionId(session.getId());
            story.setSourceRound(session.getCurrentRound());
            story.setInterviewMode(first(session.getInterviewMode(), "技术面"));
            story.setTitle(clip(title, 60));
            story.setProjectName(clip(project, 100));
            story.setSituation(firstNonBlank(draft.situation(), story.getSituation()));
            story.setTask(firstNonBlank(draft.task(), story.getTask()));
            story.setAction(firstNonBlank(draft.action(), story.getAction()));
            story.setResult(firstNonBlank(draft.result(), story.getResult()));
            story.setReflection(firstNonBlank(draft.reflection(), story.getReflection()));
            story.setEvidence(firstNonBlank(draft.evidence(), story.getEvidence()));
            story.setCompetenciesJson(jsonCodec.write(merge(
                    readCompetencies(story.getCompetenciesJson()), draft.competencies())));
            story.setFingerprint(fingerprint);
            int confidence = clamp(draft.confidence() == null ? 50 : draft.confidence(), 0, 100);
            story.setConfidence(story.getConfidence() == null ? confidence : Math.max(story.getConfidence(), confidence));
            if (story.getUsageCount() == null) story.setUsageCount(0);
            if (story.getCreatedAt() == null) story.setCreatedAt(now);
            story.setUpdatedAt(now);
            repository.save(story);
        }
    }

    private List<CandidateStoryEntity> activeStories(Long resumeId) {
        Long userId = AuthContext.userIdOrNull();
        return userId == null || AuthContext.isAdmin()
                ? repository.findByResumeIdAndDeletedAtIsNullOrderByUpdatedAtDesc(resumeId)
                : repository.findByUserIdAndResumeIdAndDeletedAtIsNullOrderByUpdatedAtDesc(userId, resumeId);
    }

    private List<CandidateStoryEntity> rankStories(ResumeView resume, JobView job, List<CandidateStoryEntity> stories) {
        String targetText = String.join(" ",
                safe(resume.targetRole()), safe(resume.selfEvaluation()),
                resume.skills() == null ? "" : String.join(" ", resume.skills()),
                resume.projects() == null ? "" : resume.projects().stream()
                        .map(project -> safe(project.name()) + " " + safe(project.techStack()) + " " + safe(project.description()))
                        .reduce("", (left, right) -> left + " " + right),
                job == null ? "" : safe(job.title()),
                job == null ? "" : safe(job.company()),
                job == null ? "" : safe(job.jobDescription()),
                job == null ? "" : safe(job.jobRequirements()),
                job == null || job.skills() == null ? "" : String.join(" ", job.skills()));
        Set<String> targetTokens = retrievalTokens(targetText);
        Set<String> resumeProjects = new LinkedHashSet<>();
        if (resume.projects() != null) {
            resume.projects().stream().map(project -> normalize(project.name())).filter(value -> !value.isBlank())
                    .forEach(resumeProjects::add);
        }
        return stories.stream()
                .sorted((left, right) -> {
                    int score = Double.compare(storyRelevance(right, targetTokens, resumeProjects),
                            storyRelevance(left, targetTokens, resumeProjects));
                    if (score != 0) return score;
                    if (left.getUpdatedAt() == null && right.getUpdatedAt() == null) return 0;
                    if (left.getUpdatedAt() == null) return 1;
                    if (right.getUpdatedAt() == null) return -1;
                    return right.getUpdatedAt().compareTo(left.getUpdatedAt());
                })
                .toList();
    }

    private double storyRelevance(CandidateStoryEntity story, Set<String> targetTokens, Set<String> resumeProjects) {
        String storyText = String.join(" ",
                safe(story.getTitle()), safe(story.getProjectName()), safe(story.getSituation()),
                safe(story.getTask()), safe(story.getAction()), safe(story.getResult()),
                safe(story.getReflection()), safe(story.getEvidence()),
                String.join(" ", readCompetencies(story.getCompetenciesJson())));
        Set<String> storyTokens = retrievalTokens(storyText);
        long overlap = targetTokens.stream().filter(storyTokens::contains).count();
        double score = Math.min(45, overlap * 3.0);
        if (!safe(story.getProjectName()).isBlank()
                && resumeProjects.contains(normalize(story.getProjectName()))) score += 20;
        if (!safe(story.getResult()).isBlank()) score += 8;
        if (!safe(story.getReflection()).isBlank()) score += 5;
        if (!safe(story.getEvidence()).isBlank()) score += 4;
        if (!safe(story.getSituation()).isBlank()) score += 3;
        if (!safe(story.getTask()).isBlank()) score += 3;
        score += Math.min(10, (story.getConfidence() == null ? 0 : story.getConfidence()) / 10.0);
        score -= Math.min(6.0, (story.getUsageCount() == null ? 0 : story.getUsageCount()) * 1.5);
        return score;
    }

    private Set<String> retrievalTokens(String text) {
        LinkedHashSet<String> tokens = new LinkedHashSet<>();
        String value = safe(text).toLowerCase(Locale.ROOT);
        for (String token : value.split("[^a-z0-9+#._-]+")) {
            if (token.length() >= 2) tokens.add(token);
        }
        String chinese = value.replaceAll("[^\\p{IsHan}]", " ");
        for (String run : chinese.split("\\s+")) {
            if (run.length() < 2) continue;
            if (run.length() <= 8) tokens.add(run);
            for (int index = 0; index < run.length() - 1; index++) {
                tokens.add(run.substring(index, index + 2));
            }
        }
        return tokens;
    }
    private CandidateStoryEntity ownedStory(Long id) {
        CandidateStoryEntity story = repository.findById(id)
                .orElseThrow(() -> new BusinessException("故事不存在：" + id));
        if (!AuthContext.canAccess(story.getUserId())) throw new BusinessException("无权访问这个故事");
        return story;
    }

    private CandidateStoryView view(CandidateStoryEntity story) {
        return new CandidateStoryView(
                story.getId(), story.getResumeId(), story.getJobId(), story.getSourceSessionId(),
                sourceSessionIds(story), story.getSourceRound(), story.getInterviewMode(), story.getTitle(), story.getProjectName(),
                safe(story.getSituation()), safe(story.getTask()), safe(story.getAction()),
                safe(story.getResult()), safe(story.getReflection()),
                readCompetencies(story.getCompetenciesJson()), safe(story.getEvidence()),
                story.getConfidence(), story.getUsageCount() == null ? 0 : story.getUsageCount(),
                story.getLastUsedAt(), story.getCreatedAt(), story.getUpdatedAt(), story.getDeletedAt(),
                story.getDataKind() == null ? "LEGACY" : story.getDataKind());
    }

    private List<Long> sourceSessionIds(CandidateStoryEntity story) {
        List<Long> values = new ArrayList<>(jsonCodec.readList(story.getSourceSessionIdsJson(), Long.class));
        if (values.isEmpty() && story.getSourceSessionId() != null) {
            values.add(story.getSourceSessionId());
        }
        return new ArrayList<>(values.stream().filter(value -> value != null).distinct().toList());
    }
    private List<String> readCompetencies(String json) {
        return jsonCodec.readList(json, String.class);
    }

    private List<String> merge(List<String> current, List<String> incoming) {
        LinkedHashSet<String> values = new LinkedHashSet<>(current == null ? List.of() : current);
        if (incoming != null) {
            incoming.stream().filter(value -> value != null && !value.isBlank())
                    .map(value -> clip(value.trim(), 40)).forEach(values::add);
        }
        return values.stream().limit(12).toList();
    }

    private List<String> inferCompetencies(String transcript) {
        LinkedHashSet<String> values = new LinkedHashSet<>();
        if (transcript.matches("(?s).*(并发|事务|幂等|缓存|索引|接口|数据库|性能).*")) values.add("技术实现");
        if (transcript.matches("(?s).*(沟通|协作|分工|推进|冲突|队友).*")) values.add("团队协作");
        if (transcript.matches("(?s).*(失败|返工|反思|改进|学习).*")) values.add("反思学习");
        if (transcript.matches("(?s).*(负责|主导|独立|我实现|我设计).*")) values.add("个人责任");
        if (values.isEmpty()) values.add("项目经历");
        return List.copyOf(values);
    }

    private String evidenceText(InterviewProjectEvidence evidence) {
        if (evidence == null) return "未提供";
        return String.join("；", List.of(
                "项目=" + safe(evidence.projectName()),
                "角色=" + safe(evidence.role()),
                "业务=" + safe(evidence.businessFlow()),
                "技术=" + safe(evidence.techStack()),
                "难点=" + safe(evidence.challenge()),
                "结果=" + safe(evidence.resultEvidence())));
    }

    static String fingerprint(Long resumeId, String projectName, String title, String action) {
        String base = safeStatic(resumeId) + "|" + normalize(projectName) + "|" + normalize(title)
                + "|" + normalize(clipStatic(action, 180));
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(base.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception exception) {
            return Integer.toHexString(base.hashCode());
        }
    }

    private static String normalize(String value) {
        return value == null ? "" : value.toLowerCase(Locale.ROOT)
                .replaceAll("[\\s\\p{Punct}，。；：！？、（）【】《》]+", "");
    }

    private static String safeStatic(Long value) { return value == null ? "" : String.valueOf(value); }
    private static String clipStatic(String value, int max) { return value == null ? "" : value.substring(0, Math.min(max, value.length())); }
    private String firstNonBlank(String incoming, String current) {
        return incoming == null || incoming.isBlank() ? safe(current) : clip(incoming.trim(), 1200);
    }
    private String first(String value, String fallback) {
        String text = safe(value).trim();
        return text.isBlank() ? safe(fallback) : text;
    }
    private int clamp(int value, int min, int max) { return Math.max(min, Math.min(max, value)); }
    private String safe(String value) { return value == null ? "" : value; }
    private String clip(String value, int max) {
        String text = safe(value).trim();
        return text.length() <= max ? text : text.substring(0, max);
    }

    private record AnswerPair(int index, String question, String answer, int weight) {}

    public record StoryBatch(List<StoryDraft> stories) {}
    public record StoryDraft(String title, String projectName, String situation, String task,
                             String action, String result, String reflection,
                             List<String> competencies, String evidence, Integer confidence) {}
}
