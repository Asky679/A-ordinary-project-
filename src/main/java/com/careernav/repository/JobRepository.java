package com.careernav.repository;

import com.careernav.entity.JobEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface JobRepository extends JpaRepository<JobEntity, Long> {
    String BROWSE_FILTERS = """
            FROM jobs
            WHERE status = 'ACTIVE' AND (valid_through IS NULL OR valid_through >= :now)
              AND (:city = '' OR city ILIKE CONCAT('%', :city, '%'))
              AND (:category = '' OR category = :category)
              AND (:education = '' OR POSITION(:education IN LOWER(education)) > 0)
              AND (:experience = '' OR POSITION(:experience IN LOWER(experience)) > 0)
              AND (:industry = '' OR POSITION(:industry IN LOWER(industry)) > 0)
              AND CASE WHEN :keyword = '' THEN TRUE
                  WHEN :phrase THEN POSITION(:keyword IN LOWER(CONCAT_WS(' ',
                      TRIM(COALESCE(title, '')), TRIM(COALESCE(company, '')), TRIM(COALESCE(city, '')),
                      TRIM(COALESCE(search_text, '')), TRIM(COALESCE(description, '')),
                      TRIM(COALESCE(job_description, '')), TRIM(COALESCE(job_requirements, ''))))) > 0
                  ELSE POSITION(:keyword IN LOWER(title)) > 0
                    OR POSITION(:keyword IN LOWER(company)) > 0
                    OR POSITION(:keyword IN LOWER(city)) > 0
                    OR POSITION(:keyword IN LOWER(search_text)) > 0
                    OR POSITION(:keyword IN LOWER(description)) > 0
                    OR POSITION(:keyword IN LOWER(job_description)) > 0
                    OR POSITION(:keyword IN LOWER(job_requirements)) > 0
                  END
            """;

    interface BrowseJobId {
        Long getId();
        long getTotal();
    }

    @Query(value = "SELECT id, COUNT(*) OVER () AS total " + BROWSE_FILTERS
            + " ORDER BY COALESCE(last_seen_at, collected_at, published_at) DESC NULLS LAST, id DESC"
            + " LIMIT :size OFFSET :offset", nativeQuery = true)
    List<BrowseJobId> browseActive(@Param("keyword") String keyword, @Param("phrase") boolean phrase,
                                    @Param("city") String city, @Param("category") String category,
                                    @Param("education") String education, @Param("experience") String experience,
                                    @Param("industry") String industry, @Param("now") LocalDateTime now,
                                    @Param("offset") long offset, @Param("size") int size);

    Optional<JobEntity> findByExternalId(String externalId);
    List<JobEntity> findBySource(String source);

    @Query(value = """
            SELECT * FROM jobs
            WHERE status = 'ACTIVE'
              AND (:keyword = '' OR title ILIKE CONCAT('%', :keyword, '%')
                   OR company ILIKE CONCAT('%', :keyword, '%')
                   OR COALESCE(display_title, '') ILIKE CONCAT('%', :keyword, '%')
                   OR COALESCE(search_text, '') ILIKE CONCAT('%', :keyword, '%'))
              AND (:city = '' OR city ILIKE CONCAT('%', :city, '%'))
            ORDER BY dataset_year DESC NULLS LAST, id DESC
            LIMIT :limit
            """, nativeQuery = true)
    List<JobEntity> searchJobs(@Param("keyword") String keyword,
                               @Param("city") String city,
                               @Param("limit") int limit);

    @Query(value = """
            SELECT * FROM jobs
            WHERE status = 'ACTIVE'
              AND id <> :id
              AND (:category = '' OR category = :category)
              AND (:city = '' OR city = :city)
            ORDER BY dataset_year DESC NULLS LAST, id DESC
            LIMIT :limit
            """, nativeQuery = true)
    List<JobEntity> findSimilar(@Param("id") Long id, @Param("category") String category,
                                @Param("city") String city, @Param("limit") int limit);

    @Query(value = """
            SELECT * FROM jobs
            WHERE status = 'ACTIVE'
              AND (:city = '' OR city ILIKE CONCAT('%', :city, '%'))
            ORDER BY dataset_year DESC NULLS LAST, id DESC
            """, nativeQuery = true)
    List<JobEntity> findRecommendationCandidates(@Param("city") String city);

    @Query(value = """
            SELECT city, COUNT(*) FROM jobs
            WHERE status = 'ACTIVE' AND city IS NOT NULL AND BTRIM(city) <> ''
            GROUP BY city
            """, nativeQuery = true)
    List<Object[]> countActiveByCity();
}
