package com.careernav.service;

import com.careernav.domain.ApiModels.InterviewMessage;
import com.careernav.domain.ApiModels.JobView;
import com.careernav.domain.ApiModels.ResumeView;
import com.careernav.entity.CandidateStoryEntity;
import com.careernav.entity.InterviewSessionEntity;
import com.careernav.repository.CandidateStoryRepository;
import com.careernav.repository.InterviewSessionRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CandidateStoryServiceTest {
    @Test
    void extractsFallbackStoryFromCandidateAnswers() {
        CandidateStoryRepository repository = mock(CandidateStoryRepository.class);
        InterviewSessionRepository sessions = mock(InterviewSessionRepository.class);
        AgentModelClient model = mock(AgentModelClient.class);
        when(model.available()).thenReturn(false);
        when(repository.existsBySourceSessionIdAndDeletedAtIsNull(8L)).thenReturn(false);
        when(repository.findFirstByResumeIdAndFingerprintAndDeletedAtIsNull(eq(1L), anyString())).thenReturn(Optional.empty());
        when(repository.save(any(CandidateStoryEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));
        CandidateStoryService service = new CandidateStoryService(
                repository, sessions, new JsonCodec(new ObjectMapper()), model);

        InterviewSessionEntity session = new InterviewSessionEntity();
        session.setId(8L);
        session.setResumeId(1L);
        session.setJobId(9L);
        session.setJobTitle("Java开发");
        session.setInterviewMode("行为面");
        session.setCurrentRound(8);
        List<InterviewMessage> messages = List.of(
                new InterviewMessage("assistant", "请讲一次冲突", LocalDateTime.now(), null, null),
                new InterviewMessage("user", "我和队友在分工上冲突，我先沟通，再主动承担联调，最后按时完成。", LocalDateTime.now(), 78, "有行动")
        );

        service.ingestCompletedSession(session, null, null, messages);

        ArgumentCaptor<CandidateStoryEntity> captor = ArgumentCaptor.forClass(CandidateStoryEntity.class);
        verify(repository).save(captor.capture());
        CandidateStoryEntity story = captor.getValue();
        assertEquals(1L, story.getResumeId());
        assertEquals(8L, story.getSourceSessionId());
        assertEquals("行为面", story.getInterviewMode());
        assertNotNull(story.getAction());
        assertEquals(60, story.getConfidence());
        assertNotNull(story.getTask());
        assertEquals(0, story.getUsageCount());
    }

    @Test
    void loadForInterviewKeepsAtMostFiveRelevantStoriesWithoutCountingUsage() {
        CandidateStoryRepository repository = mock(CandidateStoryRepository.class);
        InterviewSessionRepository sessions = mock(InterviewSessionRepository.class);
        AgentModelClient model = mock(AgentModelClient.class);
        CandidateStoryService service = new CandidateStoryService(
                repository, sessions, new JsonCodec(new ObjectMapper()), model);
        ResumeView resume = mock(ResumeView.class);
        JobView job = mock(JobView.class);
        when(resume.id()).thenReturn(1L);
        when(resume.targetRole()).thenReturn("Java后端开发");
        when(resume.skills()).thenReturn(List.of("Java", "Spring Boot", "PostgreSQL"));
        when(resume.projects()).thenReturn(List.of());
        when(resume.selfEvaluation()).thenReturn("有后端接口和数据库项目经验");
        when(job.title()).thenReturn("Java开发实习生");
        when(job.company()).thenReturn("亚信科技");
        when(job.skills()).thenReturn(List.of("Java", "MySQL", "Linux"));
        when(job.jobDescription()).thenReturn("负责Java后端接口开发");
        when(job.jobRequirements()).thenReturn("熟悉Java、Spring Boot和数据库");
        List<CandidateStoryEntity> rows = new ArrayList<>();
        for (int index = 0; index < 7; index++) {
            CandidateStoryEntity story = new CandidateStoryEntity();
            story.setId((long) (100 + index));
            story.setResumeId(1L);
            story.setTitle(index == 0 ? "CareerNav 接口设计" : "无关经历 " + index);
            story.setProjectName(index == 0 ? "CareerNav" : "其他项目");
            story.setAction(index == 0 ? "我负责Java后端接口设计，并使用Spring Boot完成参数校验。"
                    : "我参加了一次与岗位无关的活动。");
            story.setResult(index == 0 ? "接口完成前后端联调" : "");
            story.setReflection(index == 0 ? "补充了接口契约测试" : "");
            story.setConfidence(index == 0 ? 80 : 40);
            story.setUsageCount(0);
            story.setUpdatedAt(LocalDateTime.now().minusDays(index));
            rows.add(story);
        }
        when(repository.findByResumeIdAndDeletedAtIsNullOrderByUpdatedAtDesc(1L)).thenReturn(rows);

        var selected = service.loadForInterview(resume, job);

        assertEquals(5, selected.size());
        assertEquals("CareerNav 接口设计", selected.get(0).title());
        assertEquals(0, selected.get(0).usageCount());
        verify(repository, never()).save(any(CandidateStoryEntity.class));
    }

    @Test
    void markUsedStoriesIncrementsOnlyWhenAgentReportsUsage() {
        CandidateStoryRepository repository = mock(CandidateStoryRepository.class);
        InterviewSessionRepository sessions = mock(InterviewSessionRepository.class);
        AgentModelClient model = mock(AgentModelClient.class);
        CandidateStoryService service = new CandidateStoryService(
                repository, sessions, new JsonCodec(new ObjectMapper()), model);
        CandidateStoryEntity story = new CandidateStoryEntity();
        story.setId(21L);
        story.setResumeId(1L);
        story.setUsageCount(0);
        when(repository.findById(21L)).thenReturn(Optional.of(story));
        when(repository.save(any(CandidateStoryEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));

        service.markUsedStories(1L, List.of(21L, 21L));

        assertEquals(1, story.getUsageCount());
        assertNotNull(story.getLastUsedAt());
        verify(repository).save(story);
    }

    @Test
    void fingerprintIsStableAcrossWhitespaceAndPunctuation() {
        String first = CandidateStoryService.fingerprint(1L, "校园项目", "订单幂等", "我负责 接口，增加唯一约束。");
        String second = CandidateStoryService.fingerprint(1L, "校园项目", "订单幂等", "我负责接口 增加唯一约束");
        assertEquals(first, second);
    }
}
