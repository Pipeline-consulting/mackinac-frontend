export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "12.2.12"
  }
  public: {
    Tables: {
      ag_opinion_backlog: {
        Row: {
          created_at: string
          document_href_cell: string | null
          first_seen_run_id: string | null
          last_seen_run_id: string | null
          link_kind: string | null
          link_url: string | null
          opinion_number: number
          status: string
          topic: string | null
          updated_at: string
          year: number | null
        }
        Insert: {
          created_at?: string
          document_href_cell?: string | null
          first_seen_run_id?: string | null
          last_seen_run_id?: string | null
          link_kind?: string | null
          link_url?: string | null
          opinion_number: number
          status?: string
          topic?: string | null
          updated_at?: string
          year?: number | null
        }
        Update: {
          created_at?: string
          document_href_cell?: string | null
          first_seen_run_id?: string | null
          last_seen_run_id?: string | null
          link_kind?: string | null
          link_url?: string | null
          opinion_number?: number
          status?: string
          topic?: string | null
          updated_at?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ag_opinion_backlog_first_seen_run_id_fkey"
            columns: ["first_seen_run_id"]
            isOneToOne: false
            referencedRelation: "ag_opinion_scrape_runs"
            referencedColumns: ["run_id"]
          },
          {
            foreignKeyName: "ag_opinion_backlog_last_seen_run_id_fkey"
            columns: ["last_seen_run_id"]
            isOneToOne: false
            referencedRelation: "ag_opinion_scrape_runs"
            referencedColumns: ["run_id"]
          },
        ]
      }
      ag_opinion_scrape_rows: {
        Row: {
          all_hrefs: Json | null
          character_count: number | null
          content_hash: string | null
          content_type: string | null
          created_at: string
          document_href_cell: string | null
          document_url: string | null
          document_url_kind: string | null
          http_status: number | null
          id: string
          in_scope: boolean
          opinion_number: number
          opinion_number_raw: string | null
          page_count: number | null
          pdf_sha256: string | null
          raw_text: string | null
          run_id: string
          scraped_at: string
          source: string
          source_url: string | null
          status: string
          topic: string | null
          year: number | null
        }
        Insert: {
          all_hrefs?: Json | null
          character_count?: number | null
          content_hash?: string | null
          content_type?: string | null
          created_at?: string
          document_href_cell?: string | null
          document_url?: string | null
          document_url_kind?: string | null
          http_status?: number | null
          id?: string
          in_scope?: boolean
          opinion_number: number
          opinion_number_raw?: string | null
          page_count?: number | null
          pdf_sha256?: string | null
          raw_text?: string | null
          run_id: string
          scraped_at?: string
          source?: string
          source_url?: string | null
          status: string
          topic?: string | null
          year?: number | null
        }
        Update: {
          all_hrefs?: Json | null
          character_count?: number | null
          content_hash?: string | null
          content_type?: string | null
          created_at?: string
          document_href_cell?: string | null
          document_url?: string | null
          document_url_kind?: string | null
          http_status?: number | null
          id?: string
          in_scope?: boolean
          opinion_number?: number
          opinion_number_raw?: string | null
          page_count?: number | null
          pdf_sha256?: string | null
          raw_text?: string | null
          run_id?: string
          scraped_at?: string
          source?: string
          source_url?: string | null
          status?: string
          topic?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ag_opinion_scrape_rows_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "ag_opinion_scrape_runs"
            referencedColumns: ["run_id"]
          },
        ]
      }
      ag_opinion_scrape_runs: {
        Row: {
          created_at: string
          id: string
          in_scope_opinion_numbers: number[]
          pending_opinion_numbers: number[]
          rows_in_scope: number
          rows_pending: number
          rows_total: number
          run_id: string
          scraped_at: string
          table_updated_label: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          in_scope_opinion_numbers?: number[]
          pending_opinion_numbers?: number[]
          rows_in_scope: number
          rows_pending: number
          rows_total: number
          run_id: string
          scraped_at?: string
          table_updated_label?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          in_scope_opinion_numbers?: number[]
          pending_opinion_numbers?: number[]
          rows_in_scope?: number
          rows_pending?: number
          rows_total?: number
          run_id?: string
          scraped_at?: string
          table_updated_label?: string | null
        }
        Relationships: []
      }
      agent_conversations: {
        Row: {
          agent_id: string | null
          conversation_url: string | null
          created_at: string
          external_conversation_id: string | null
          id: string
          is_shared: boolean
          last_message_at: string
          message_count: number | null
          pinned: boolean | null
          regulation_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          agent_id?: string | null
          conversation_url?: string | null
          created_at?: string
          external_conversation_id?: string | null
          id?: string
          is_shared?: boolean
          last_message_at?: string
          message_count?: number | null
          pinned?: boolean | null
          regulation_id?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_id?: string | null
          conversation_url?: string | null
          created_at?: string
          external_conversation_id?: string | null
          id?: string
          is_shared?: boolean
          last_message_at?: string
          message_count?: number | null
          pinned?: boolean | null
          regulation_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_conversations_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "user_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_conversations_regulation_id_fkey"
            columns: ["regulation_id"]
            isOneToOne: false
            referencedRelation: "regulations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_knowledge: {
        Row: {
          content: string
          content_type: string | null
          created_at: string
          id: string
          regulation_ids: string[] | null
          source_url: string | null
          tags: string[] | null
          title: string
          updated_at: string
          user_agent_id: string
        }
        Insert: {
          content: string
          content_type?: string | null
          created_at?: string
          id?: string
          regulation_ids?: string[] | null
          source_url?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string
          user_agent_id: string
        }
        Update: {
          content?: string
          content_type?: string | null
          created_at?: string
          id?: string
          regulation_ids?: string[] | null
          source_url?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string
          user_agent_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_knowledge_user_agent_id_fkey"
            columns: ["user_agent_id"]
            isOneToOne: false
            referencedRelation: "user_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          metadata: Json | null
          sender: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
          sender: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          sender?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "agent_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_settings: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          settings: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          settings?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          settings?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_settings_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "user_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      agents: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          status: string
          system_prompt: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status: string
          system_prompt?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: string
          system_prompt?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ai_position_suggestions: {
        Row: {
          basis_summary: string | null
          basis_tier: number
          bill_id: string
          citations: Json
          confidence: number | null
          corpus_snapshot: string | null
          created_at: string
          id: string
          model_version: string | null
          position: string
          rationale: string | null
          related_bill_ids: string[]
          requires_human_review: boolean
          superseded_by: string | null
        }
        Insert: {
          basis_summary?: string | null
          basis_tier: number
          bill_id: string
          citations?: Json
          confidence?: number | null
          corpus_snapshot?: string | null
          created_at?: string
          id?: string
          model_version?: string | null
          position: string
          rationale?: string | null
          related_bill_ids?: string[]
          requires_human_review?: boolean
          superseded_by?: string | null
        }
        Update: {
          basis_summary?: string | null
          basis_tier?: number
          bill_id?: string
          citations?: Json
          confidence?: number | null
          corpus_snapshot?: string | null
          created_at?: string
          id?: string
          model_version?: string | null
          position?: string
          rationale?: string | null
          related_bill_ids?: string[]
          requires_human_review?: boolean
          superseded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_position_suggestions_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_position_suggestions_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "ai_position_suggestions"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_sessions: {
        Row: {
          context_pointer: Json | null
          conversation_id: string | null
          created_at: string
          id: string
          last_active_at: string | null
          opened_document_id: string
          project_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          context_pointer?: Json | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          last_active_at?: string | null
          opened_document_id: string
          project_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          context_pointer?: Json | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          last_active_at?: string | null
          opened_document_id?: string
          project_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_sessions_opened_document_id_fkey"
            columns: ["opened_document_id"]
            isOneToOne: false
            referencedRelation: "project_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistant_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_document_search: {
        Row: {
          bill_document_id: string
          bill_id: string
          bill_type: string
          legislative_cycle: string
          refreshed_at: string
          tsv: unknown
        }
        Insert: {
          bill_document_id: string
          bill_id: string
          bill_type: string
          legislative_cycle: string
          refreshed_at?: string
          tsv: unknown
        }
        Update: {
          bill_document_id?: string
          bill_id?: string
          bill_type?: string
          legislative_cycle?: string
          refreshed_at?: string
          tsv?: unknown
        }
        Relationships: [
          {
            foreignKeyName: "bill_document_search_bill_document_id_fkey"
            columns: ["bill_document_id"]
            isOneToOne: true
            referencedRelation: "bill_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_document_search_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_documents: {
        Row: {
          bill_id: string
          content_hash: string | null
          created_at: string
          document_type: string | null
          file_type: string | null
          file_url: string
          html_content: string | null
          id: string
          name: string | null
          source: string
          updated_at: string
          uploaded_by: string | null
        }
        Insert: {
          bill_id: string
          content_hash?: string | null
          created_at?: string
          document_type?: string | null
          file_type?: string | null
          file_url: string
          html_content?: string | null
          id?: string
          name?: string | null
          source?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          bill_id?: string
          content_hash?: string | null
          created_at?: string
          document_type?: string | null
          file_type?: string | null
          file_url?: string
          html_content?: string | null
          id?: string
          name?: string | null
          source?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_documents_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_expert_flags: {
        Row: {
          bill_id: string
          created_at: string
          email_error: string | null
          email_sent_at: string | null
          expert_id: string
          flagged_at: string
          flagged_by: string | null
          id: string
          note: string | null
        }
        Insert: {
          bill_id: string
          created_at?: string
          email_error?: string | null
          email_sent_at?: string | null
          expert_id: string
          flagged_at?: string
          flagged_by?: string | null
          id?: string
          note?: string | null
        }
        Update: {
          bill_id?: string
          created_at?: string
          email_error?: string | null
          email_sent_at?: string | null
          expert_id?: string
          flagged_at?: string
          flagged_by?: string | null
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_expert_flags_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_expert_flags_expert_id_fkey"
            columns: ["expert_id"]
            isOneToOne: false
            referencedRelation: "bill_experts"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_expert_requests: {
        Row: {
          bill_id: string
          created_at: string
          email_error: string | null
          email_sent_at: string | null
          expert_email: string
          expert_id: string | null
          expert_name: string
          id: string
          note: string | null
          requested_at: string
          requested_by: string | null
          responded_at: string | null
          response_position: string | null
          response_priority: string | null
          response_reasoning: string | null
          status: string
          token_expires_at: string
          token_hash: string
          updated_at: string
        }
        Insert: {
          bill_id: string
          created_at?: string
          email_error?: string | null
          email_sent_at?: string | null
          expert_email: string
          expert_id?: string | null
          expert_name: string
          id?: string
          note?: string | null
          requested_at?: string
          requested_by?: string | null
          responded_at?: string | null
          response_position?: string | null
          response_priority?: string | null
          response_reasoning?: string | null
          status?: string
          token_expires_at: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          bill_id?: string
          created_at?: string
          email_error?: string | null
          email_sent_at?: string | null
          expert_email?: string
          expert_id?: string | null
          expert_name?: string
          id?: string
          note?: string | null
          requested_at?: string
          requested_by?: string | null
          responded_at?: string | null
          response_position?: string | null
          response_priority?: string | null
          response_reasoning?: string | null
          status?: string
          token_expires_at?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_expert_requests_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_expert_requests_expert_id_fkey"
            columns: ["expert_id"]
            isOneToOne: false
            referencedRelation: "bill_experts"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_experts: {
        Row: {
          created_at: string
          created_by: string | null
          email: string
          first_name: string
          focus_area: string | null
          id: string
          is_active: boolean
          last_name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          email: string
          first_name: string
          focus_area?: string | null
          id?: string
          is_active?: boolean
          last_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string
          first_name?: string
          focus_area?: string | null
          id?: string
          is_active?: boolean
          last_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      bill_feed_state: {
        Row: {
          last_query: string
          updated_at: string
          user_id: string
        }
        Insert: {
          last_query?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          last_query?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bill_feed_views: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          query: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          query: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          query?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bill_generated_summaries: {
        Row: {
          bill_id: string
          created_at: string
          id: string
          model_version: string | null
          source_content_hash: string | null
          source_document_id: string | null
          summary: string
          superseded_by: string | null
          used_full_text: boolean
        }
        Insert: {
          bill_id: string
          created_at?: string
          id?: string
          model_version?: string | null
          source_content_hash?: string | null
          source_document_id?: string | null
          summary: string
          superseded_by?: string | null
          used_full_text?: boolean
        }
        Update: {
          bill_id?: string
          created_at?: string
          id?: string
          model_version?: string | null
          source_content_hash?: string | null
          source_document_id?: string | null
          summary?: string
          superseded_by?: string | null
          used_full_text?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "bill_generated_summaries_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_generated_summaries_source_document_id_fkey"
            columns: ["source_document_id"]
            isOneToOne: false
            referencedRelation: "bill_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_generated_summaries_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "bill_generated_summaries"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_michiganvotes: {
        Row: {
          analysis_saved_on: string | null
          bill_id: string | null
          bill_number: string
          bill_type: string
          created_at: string
          has_mackinac_analysis: boolean
          id: string
          legislative_cycle: string
          mackinac_analysis: string | null
          mcl_refs: string[]
          mv_resolution_id: number
          tie_bars: Json
          topic_ids: number[]
          topics: string[]
          updated_at: string
        }
        Insert: {
          analysis_saved_on?: string | null
          bill_id?: string | null
          bill_number: string
          bill_type: string
          created_at?: string
          has_mackinac_analysis?: boolean
          id?: string
          legislative_cycle: string
          mackinac_analysis?: string | null
          mcl_refs?: string[]
          mv_resolution_id: number
          tie_bars?: Json
          topic_ids?: number[]
          topics?: string[]
          updated_at?: string
        }
        Update: {
          analysis_saved_on?: string | null
          bill_id?: string | null
          bill_number?: string
          bill_type?: string
          created_at?: string
          has_mackinac_analysis?: boolean
          id?: string
          legislative_cycle?: string
          mackinac_analysis?: string | null
          mcl_refs?: string[]
          mv_resolution_id?: number
          tie_bars?: Json
          topic_ids?: number[]
          topics?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_michiganvotes_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: true
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_notes: {
        Row: {
          author_id: string
          bill_id: string
          content: string
          created_at: string
          id: string
          is_pinned: boolean
          updated_at: string
        }
        Insert: {
          author_id: string
          bill_id: string
          content: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          updated_at?: string
        }
        Update: {
          author_id?: string
          bill_id?: string
          content?: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_notes_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_relevance_density_cache: {
        Row: {
          algo_version: string
          bill_id: string
          c2: number
          computed_at: string
          detail: Json
          input_hash: string | null
        }
        Insert: {
          algo_version: string
          bill_id: string
          c2: number
          computed_at?: string
          detail?: Json
          input_hash?: string | null
        }
        Update: {
          algo_version?: string
          bill_id?: string
          c2?: number
          computed_at?: string
          detail?: Json
          input_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_relevance_density_cache_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_relevance_scores: {
        Row: {
          algo_version: string
          bill_id: string
          components: Json
          computed_at: string
          data_completeness: number
          exclusion_rule: string | null
          exclusion_topics: string[]
          is_excluded: boolean
          score: number | null
          website_topics: string[]
        }
        Insert: {
          algo_version: string
          bill_id: string
          components?: Json
          computed_at?: string
          data_completeness: number
          exclusion_rule?: string | null
          exclusion_topics?: string[]
          is_excluded?: boolean
          score?: number | null
          website_topics?: string[]
        }
        Update: {
          algo_version?: string
          bill_id?: string
          components?: Json
          computed_at?: string
          data_completeness?: number
          exclusion_rule?: string | null
          exclusion_topics?: string[]
          is_excluded?: boolean
          score?: number | null
          website_topics?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "bill_relevance_scores_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: true
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_scrape_runs: {
        Row: {
          checkbox: string | null
          created_at: string
          detail_fetched: number
          error_summary: string | null
          errors: number
          existing_changed: number
          finished_at: string | null
          id: string
          inserted: number
          legislative_cycle: string | null
          list_rows: number
          list_skipped: number
          mode: string
          run_id: string
          session: string | null
          skipped: number
          started_at: string
          status: string
          updated: number
          updated_at: string
          written_bill_ids: string[]
        }
        Insert: {
          checkbox?: string | null
          created_at?: string
          detail_fetched?: number
          error_summary?: string | null
          errors?: number
          existing_changed?: number
          finished_at?: string | null
          id?: string
          inserted?: number
          legislative_cycle?: string | null
          list_rows?: number
          list_skipped?: number
          mode: string
          run_id: string
          session?: string | null
          skipped?: number
          started_at?: string
          status: string
          updated?: number
          updated_at?: string
          written_bill_ids?: string[]
        }
        Update: {
          checkbox?: string | null
          created_at?: string
          detail_fetched?: number
          error_summary?: string | null
          errors?: number
          existing_changed?: number
          finished_at?: string | null
          id?: string
          inserted?: number
          legislative_cycle?: string | null
          list_rows?: number
          list_skipped?: number
          mode?: string
          run_id?: string
          session?: string | null
          skipped?: number
          started_at?: string
          status?: string
          updated?: number
          updated_at?: string
          written_bill_ids?: string[]
        }
        Relationships: []
      }
      bill_status_history: {
        Row: {
          action: string
          action_date: string | null
          action_hash: string
          bill_id: string
          created_at: string
          id: string
          journal: string | null
          journal_detail: string | null
          journal_type: string | null
          journal_url: string | null
          sequence: number | null
          source: string
          status: string | null
        }
        Insert: {
          action: string
          action_date?: string | null
          action_hash: string
          bill_id: string
          created_at?: string
          id?: string
          journal?: string | null
          journal_detail?: string | null
          journal_type?: string | null
          journal_url?: string | null
          sequence?: number | null
          source?: string
          status?: string | null
        }
        Update: {
          action?: string
          action_date?: string | null
          action_hash?: string
          bill_id?: string
          created_at?: string
          id?: string
          journal?: string | null
          journal_detail?: string | null
          journal_type?: string | null
          journal_url?: string | null
          sequence?: number | null
          source?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_status_history_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_user_tag_bills: {
        Row: {
          bill_id: string
          created_at: string
          tag_id: string
        }
        Insert: {
          bill_id: string
          created_at?: string
          tag_id: string
        }
        Update: {
          bill_id?: string
          created_at?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_user_tag_bills_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_user_tag_bills_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "bill_user_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_user_tags: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      bills: {
        Row: {
          bill_number: string
          bill_type: string
          co_sponsors: string[]
          committee: string | null
          content_hash: string | null
          created_at: string
          description: string | null
          full_text_url: string | null
          id: string
          impact_areas: string[]
          introduced_date: string | null
          last_action: string | null
          last_action_at: string | null
          legislative_cycle: string
          mcl_refs: string[]
          relevance_excluded: boolean
          scraped_at: string | null
          source_id: string
          source_url: string | null
          sponsor: string | null
          status: string | null
          status_raw: string | null
          summaries: Json | null
          title: string | null
          updated_at: string
        }
        Insert: {
          bill_number: string
          bill_type: string
          co_sponsors?: string[]
          committee?: string | null
          content_hash?: string | null
          created_at?: string
          description?: string | null
          full_text_url?: string | null
          id?: string
          impact_areas?: string[]
          introduced_date?: string | null
          last_action?: string | null
          last_action_at?: string | null
          legislative_cycle: string
          mcl_refs?: string[]
          relevance_excluded?: boolean
          scraped_at?: string | null
          source_id: string
          source_url?: string | null
          sponsor?: string | null
          status?: string | null
          status_raw?: string | null
          summaries?: Json | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          bill_number?: string
          bill_type?: string
          co_sponsors?: string[]
          committee?: string | null
          content_hash?: string | null
          created_at?: string
          description?: string | null
          full_text_url?: string | null
          id?: string
          impact_areas?: string[]
          introduced_date?: string | null
          last_action?: string | null
          last_action_at?: string | null
          legislative_cycle?: string
          mcl_refs?: string[]
          relevance_excluded?: boolean
          scraped_at?: string | null
          source_id?: string
          source_url?: string | null
          sponsor?: string | null
          status?: string | null
          status_raw?: string | null
          summaries?: Json | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      chat_attachments: {
        Row: {
          conversation_id: string
          created_at: string | null
          file_name: string
          file_size: number | null
          file_type: string
          id: string
          message_index: number
          message_role: string
          preview_url: string | null
          storage_url: string
          user_id: string
        }
        Insert: {
          conversation_id: string
          created_at?: string | null
          file_name: string
          file_size?: number | null
          file_type: string
          id?: string
          message_index: number
          message_role: string
          preview_url?: string | null
          storage_url: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string
          id?: string
          message_index?: number
          message_role?: string
          preview_url?: string | null
          storage_url?: string
          user_id?: string
        }
        Relationships: []
      }
      cross_cycle_links: {
        Row: {
          bill_id: string
          confidence: number | null
          created_at: string
          created_by: string | null
          id: string
          match_type: string
          prior_bill_id: string
        }
        Insert: {
          bill_id: string
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          match_type: string
          prior_bill_id: string
        }
        Update: {
          bill_id?: string
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          match_type?: string
          prior_bill_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cross_cycle_links_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cross_cycle_links_prior_bill_id_fkey"
            columns: ["prior_bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      court_opinions: {
        Row: {
          case_name: string
          case_name_full: string | null
          case_name_short: string | null
          char_count: number
          citation_count: number
          citations: Json
          cl_source: string
          cluster_id: number
          content_hash: string
          court_id: string
          court_name: string
          courtlistener_url: string
          created_at: string
          date_filed: string
          disposition: string | null
          docket_number: string | null
          extraction_method: string
          filepath_pdf_harvard: string | null
          full_text: string
          id: string
          judges: string | null
          keep_reason: string
          official_citation: string | null
          opinions: Json
          precedential_status: string
          regional_citation: string | null
          snapshot_date: string
          summary: string | null
          syllabus: string | null
          updated_at: string
        }
        Insert: {
          case_name: string
          case_name_full?: string | null
          case_name_short?: string | null
          char_count: number
          citation_count?: number
          citations?: Json
          cl_source: string
          cluster_id: number
          content_hash: string
          court_id: string
          court_name: string
          courtlistener_url: string
          created_at?: string
          date_filed: string
          disposition?: string | null
          docket_number?: string | null
          extraction_method: string
          filepath_pdf_harvard?: string | null
          full_text: string
          id?: string
          judges?: string | null
          keep_reason: string
          official_citation?: string | null
          opinions?: Json
          precedential_status: string
          regional_citation?: string | null
          snapshot_date: string
          summary?: string | null
          syllabus?: string | null
          updated_at?: string
        }
        Update: {
          case_name?: string
          case_name_full?: string | null
          case_name_short?: string | null
          char_count?: number
          citation_count?: number
          citations?: Json
          cl_source?: string
          cluster_id?: number
          content_hash?: string
          court_id?: string
          court_name?: string
          courtlistener_url?: string
          created_at?: string
          date_filed?: string
          disposition?: string | null
          docket_number?: string | null
          extraction_method?: string
          filepath_pdf_harvard?: string | null
          full_text?: string
          id?: string
          judges?: string | null
          keep_reason?: string
          official_citation?: string | null
          opinions?: Json
          precedential_status?: string
          regional_citation?: string | null
          snapshot_date?: string
          summary?: string | null
          syllabus?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      files: {
        Row: {
          created_at: string
          id: string
          mime_type: string
          name: string
          project_id: string
          public_url: string | null
          source_url: string | null
          storage_path: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          mime_type?: string
          name: string
          project_id: string
          public_url?: string | null
          source_url?: string | null
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          mime_type?: string
          name?: string
          project_id?: string
          public_url?: string | null
          source_url?: string | null
          storage_path?: string
          user_id?: string
        }
        Relationships: []
      }
      fiscal_agency_analyses: {
        Row: {
          agency: string
          analysis_date: string | null
          analysis_stage: string
          content: string | null
          content_hash: string | null
          created_at: string
          extraction_method: string | null
          file_ext: string
          file_sha256: string | null
          file_url: string
          hold_reason: string | null
          id: string
          link_text: string
          page_count: number | null
          scraped_at: string
          session: string
          status: string
          title: string | null
          updated_at: string
        }
        Insert: {
          agency: string
          analysis_date?: string | null
          analysis_stage?: string
          content?: string | null
          content_hash?: string | null
          created_at?: string
          extraction_method?: string | null
          file_ext?: string
          file_sha256?: string | null
          file_url: string
          hold_reason?: string | null
          id?: string
          link_text?: string
          page_count?: number | null
          scraped_at?: string
          session: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          agency?: string
          analysis_date?: string | null
          analysis_stage?: string
          content?: string | null
          content_hash?: string | null
          created_at?: string
          extraction_method?: string | null
          file_ext?: string
          file_sha256?: string | null
          file_url?: string
          hold_reason?: string | null
          id?: string
          link_text?: string
          page_count?: number | null
          scraped_at?: string
          session?: string
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      fiscal_agency_analysis_bills: {
        Row: {
          analysis_id: string
          bill_id: string | null
          bill_number: string
          bill_page_url: string | null
          bill_type: string
          created_at: string
          id: string
          legislative_cycle: string
          source_id: string | null
        }
        Insert: {
          analysis_id: string
          bill_id?: string | null
          bill_number: string
          bill_page_url?: string | null
          bill_type: string
          created_at?: string
          id?: string
          legislative_cycle: string
          source_id?: string | null
        }
        Update: {
          analysis_id?: string
          bill_id?: string | null
          bill_number?: string
          bill_page_url?: string | null
          bill_type?: string
          created_at?: string
          id?: string
          legislative_cycle?: string
          source_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_agency_analysis_bills_analysis_id_fkey"
            columns: ["analysis_id"]
            isOneToOne: false
            referencedRelation: "fiscal_agency_analyses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_agency_analysis_bills_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_agency_analysis_public_acts: {
        Row: {
          analysis_id: string
          created_at: string
          effective_date: string | null
          effective_date_raw: string | null
          id: string
          pa_number: number
          pa_year: number
          subject: string | null
        }
        Insert: {
          analysis_id: string
          created_at?: string
          effective_date?: string | null
          effective_date_raw?: string | null
          id?: string
          pa_number: number
          pa_year: number
          subject?: string | null
        }
        Update: {
          analysis_id?: string
          created_at?: string
          effective_date?: string | null
          effective_date_raw?: string | null
          id?: string
          pa_number?: number
          pa_year?: number
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_agency_analysis_public_acts_analysis_id_fkey"
            columns: ["analysis_id"]
            isOneToOne: false
            referencedRelation: "fiscal_agency_analyses"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_agency_analysis_search: {
        Row: {
          agency: string
          analysis_id: string
          refreshed_at: string
          session: string
          tsv: unknown
        }
        Insert: {
          agency: string
          analysis_id: string
          refreshed_at?: string
          session: string
          tsv: unknown
        }
        Update: {
          agency?: string
          analysis_id?: string
          refreshed_at?: string
          session?: string
          tsv?: unknown
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_agency_analysis_search_analysis_id_fkey"
            columns: ["analysis_id"]
            isOneToOne: true
            referencedRelation: "fiscal_agency_analyses"
            referencedColumns: ["id"]
          },
        ]
      }
      highlights: {
        Row: {
          color: Database["public"]["Enums"]["highlight_color"]
          conversation_id: string | null
          created_at: string
          document_id: string | null
          id: string
          message_id: string | null
          note: string | null
          project_id: string | null
          project_uuid: string | null
          source_type: Database["public"]["Enums"]["highlight_source_type"]
          tags: string[] | null
          text: string
          updated_at: string
          user_id: string
        }
        Insert: {
          color?: Database["public"]["Enums"]["highlight_color"]
          conversation_id?: string | null
          created_at?: string
          document_id?: string | null
          id?: string
          message_id?: string | null
          note?: string | null
          project_id?: string | null
          project_uuid?: string | null
          source_type?: Database["public"]["Enums"]["highlight_source_type"]
          tags?: string[] | null
          text: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: Database["public"]["Enums"]["highlight_color"]
          conversation_id?: string | null
          created_at?: string
          document_id?: string | null
          id?: string
          message_id?: string | null
          note?: string | null
          project_id?: string | null
          project_uuid?: string | null
          source_type?: Database["public"]["Enums"]["highlight_source_type"]
          tags?: string[] | null
          text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "highlights_project_uuid_fkey"
            columns: ["project_uuid"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      idea_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          idea_id: string
          parent_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          idea_id: string
          parent_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          idea_id?: string
          parent_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "idea_comments_idea_id_fkey"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "idea_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "idea_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      idea_votes: {
        Row: {
          created_at: string
          id: string
          idea_id: string
          user_id: string
          vote_type: number
        }
        Insert: {
          created_at?: string
          id?: string
          idea_id: string
          user_id: string
          vote_type: number
        }
        Update: {
          created_at?: string
          id?: string
          idea_id?: string
          user_id?: string
          vote_type?: number
        }
        Relationships: [
          {
            foreignKeyName: "idea_votes_idea_id_fkey"
            columns: ["idea_id"]
            isOneToOne: false
            referencedRelation: "ideas"
            referencedColumns: ["id"]
          },
        ]
      }
      ideas: {
        Row: {
          created_at: string
          description: string | null
          desired_outcome: string | null
          id: string
          problem_statement: string | null
          screenshot_url: string | null
          status: Database["public"]["Enums"]["idea_status"]
          title: string
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          desired_outcome?: string | null
          id?: string
          problem_statement?: string | null
          screenshot_url?: string | null
          status?: Database["public"]["Enums"]["idea_status"]
          title: string
          type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          desired_outcome?: string | null
          id?: string
          problem_statement?: string | null
          screenshot_url?: string | null
          status?: Database["public"]["Enums"]["idea_status"]
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mackinac_issue_areas: {
        Row: {
          created_at: string
          label: string
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          label: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          label?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      mackinac_topic_stance: {
        Row: {
          marked_at: string | null
          marked_by: string | null
          notes: string | null
          source: string
          stance: string
          updated_at: string
          website_topic: string
        }
        Insert: {
          marked_at?: string | null
          marked_by?: string | null
          notes?: string | null
          source?: string
          stance: string
          updated_at?: string
          website_topic: string
        }
        Update: {
          marked_at?: string | null
          marked_by?: string | null
          notes?: string | null
          source?: string
          stance?: string
          updated_at?: string
          website_topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "mackinac_topic_stance_website_topic_fkey"
            columns: ["website_topic"]
            isOneToOne: true
            referencedRelation: "michiganvotes_website_topics"
            referencedColumns: ["label"]
          },
        ]
      }
      mcpp_positions: {
        Row: {
          bill_id: string
          department: string[]
          expert_id: string | null
          id: string
          is_watched: boolean
          position: string | null
          priority: string | null
          set_at: string
          set_by: string | null
          updated_at: string
          workflow_status: string | null
        }
        Insert: {
          bill_id: string
          department?: string[]
          expert_id?: string | null
          id?: string
          is_watched?: boolean
          position?: string | null
          priority?: string | null
          set_at?: string
          set_by?: string | null
          updated_at?: string
          workflow_status?: string | null
        }
        Update: {
          bill_id?: string
          department?: string[]
          expert_id?: string | null
          id?: string
          is_watched?: boolean
          position?: string | null
          priority?: string | null
          set_at?: string
          set_by?: string | null
          updated_at?: string
          workflow_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mcpp_positions_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: true
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mcpp_positions_expert_id_fkey"
            columns: ["expert_id"]
            isOneToOne: false
            referencedRelation: "bill_experts"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_events: {
        Row: {
          created_at: string
          donor_name: string | null
          duration_minutes: number
          id: string
          meeting_type: string | null
          scheduled_at: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          donor_name?: string | null
          duration_minutes?: number
          id?: string
          meeting_type?: string | null
          scheduled_at: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          donor_name?: string | null
          duration_minutes?: number
          id?: string
          meeting_type?: string | null
          scheduled_at?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      meeting_notes: {
        Row: {
          answered_questions: Json | null
          created_at: string
          event_id: string
          id: string
          meeting_event_id: string | null
          recording_duration: number | null
          transcript: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          answered_questions?: Json | null
          created_at?: string
          event_id: string
          id?: string
          meeting_event_id?: string | null
          recording_duration?: number | null
          transcript?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          answered_questions?: Json | null
          created_at?: string
          event_id?: string
          id?: string
          meeting_event_id?: string | null
          recording_duration?: number | null
          transcript?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_notes_meeting_event_id_fkey"
            columns: ["meeting_event_id"]
            isOneToOne: false
            referencedRelation: "meeting_events"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_question_templates: {
        Row: {
          created_at: string
          id: string
          is_default: boolean | null
          meeting_type: string
          questions: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean | null
          meeting_type: string
          questions?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean | null
          meeting_type?: string
          questions?: Json
          updated_at?: string
        }
        Relationships: []
      }
      message_feedback: {
        Row: {
          agent_response: string
          conversation_id: string
          created_at: string
          feedback_text: string | null
          feedback_type: string
          id: string
          resolved: boolean
          updated_at: string
          user_id: string
          user_message: string
        }
        Insert: {
          agent_response: string
          conversation_id: string
          created_at?: string
          feedback_text?: string | null
          feedback_type: string
          id?: string
          resolved?: boolean
          updated_at?: string
          user_id: string
          user_message: string
        }
        Update: {
          agent_response?: string
          conversation_id?: string
          created_at?: string
          feedback_text?: string | null
          feedback_type?: string
          id?: string
          resolved?: boolean
          updated_at?: string
          user_id?: string
          user_message?: string
        }
        Relationships: []
      }
      michiganvotes_website_topics: {
        Row: {
          created_at: string
          label: string
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          label: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          label?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      mv_category_website_topic_map: {
        Row: {
          category_name: string
          created_at: string
          is_unmapped: boolean
          notes: string | null
          source: string
          updated_at: string
          website_topics: string[]
        }
        Insert: {
          category_name: string
          created_at?: string
          is_unmapped?: boolean
          notes?: string | null
          source?: string
          updated_at?: string
          website_topics?: string[]
        }
        Update: {
          category_name?: string
          created_at?: string
          is_unmapped?: boolean
          notes?: string | null
          source?: string
          updated_at?: string
          website_topics?: string[]
        }
        Relationships: []
      }
      mv_prefix_website_topic_map: {
        Row: {
          created_at: string
          is_unmapped: boolean
          notes: string | null
          topic_prefix: string
          updated_at: string
          website_topics: string[]
        }
        Insert: {
          created_at?: string
          is_unmapped?: boolean
          notes?: string | null
          topic_prefix: string
          updated_at?: string
          website_topics?: string[]
        }
        Update: {
          created_at?: string
          is_unmapped?: boolean
          notes?: string | null
          topic_prefix?: string
          updated_at?: string
          website_topics?: string[]
        }
        Relationships: []
      }
      mv_topic_issue_area_map: {
        Row: {
          created_at: string
          is_unmapped: boolean
          issue_areas: string[]
          notes: string | null
          topic_prefix: string
          updated_at: string
          weights: Json | null
        }
        Insert: {
          created_at?: string
          is_unmapped?: boolean
          issue_areas?: string[]
          notes?: string | null
          topic_prefix: string
          updated_at?: string
          weights?: Json | null
        }
        Update: {
          created_at?: string
          is_unmapped?: boolean
          issue_areas?: string[]
          notes?: string | null
          topic_prefix?: string
          updated_at?: string
          weights?: Json | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link: string | null
          metadata: Json | null
          read: boolean
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          link?: string | null
          metadata?: Json | null
          read?: boolean
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          metadata?: Json | null
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      otp_codes: {
        Row: {
          code: string
          created_at: string | null
          email: string
          expires_at: string
          id: string
          type: string
          used_at: string | null
        }
        Insert: {
          code: string
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          type: string
          used_at?: string | null
        }
        Update: {
          code?: string
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          type?: string
          used_at?: string | null
        }
        Relationships: []
      }
      position_documents: {
        Row: {
          chunk_mode: string
          created_at: string
          doc_key: string
          file_name: string | null
          id: string
          issue_area: string | null
          outlet: string
          published_date: string | null
          source_type: string
          source_url: string | null
          stance_bearing: boolean
          title: string
          updated_at: string
        }
        Insert: {
          chunk_mode: string
          created_at?: string
          doc_key: string
          file_name?: string | null
          id?: string
          issue_area?: string | null
          outlet?: string
          published_date?: string | null
          source_type: string
          source_url?: string | null
          stance_bearing?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          chunk_mode?: string
          created_at?: string
          doc_key?: string
          file_name?: string | null
          id?: string
          issue_area?: string | null
          outlet?: string
          published_date?: string | null
          source_type?: string
          source_url?: string | null
          stance_bearing?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      position_recommendations: {
        Row: {
          cited_article_id: string | null
          cited_article_url: string | null
          created_at: string
          document_id: string
          id: string
          issue_area: string | null
          published_date: string | null
          recommendation_number: number
          recommendation_text: string
          source_url: string | null
          updated_at: string
        }
        Insert: {
          cited_article_id?: string | null
          cited_article_url?: string | null
          created_at?: string
          document_id: string
          id?: string
          issue_area?: string | null
          published_date?: string | null
          recommendation_number: number
          recommendation_text: string
          source_url?: string | null
          updated_at?: string
        }
        Update: {
          cited_article_id?: string | null
          cited_article_url?: string | null
          created_at?: string
          document_id?: string
          id?: string
          issue_area?: string | null
          published_date?: string | null
          recommendation_number?: number
          recommendation_text?: string
          source_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "position_recommendations_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "position_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      position_sections: {
        Row: {
          body_text: string
          created_at: string
          document_id: string
          id: string
          issue_area: string | null
          published_date: string | null
          section_key: string
          section_title: string
          sequence: number
          source_url: string | null
          updated_at: string
        }
        Insert: {
          body_text: string
          created_at?: string
          document_id: string
          id?: string
          issue_area?: string | null
          published_date?: string | null
          section_key: string
          section_title: string
          sequence?: number
          source_url?: string | null
          updated_at?: string
        }
        Update: {
          body_text?: string
          created_at?: string
          document_id?: string
          id?: string
          issue_area?: string | null
          published_date?: string | null
          section_key?: string
          section_title?: string
          sequence?: number
          source_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "position_sections_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "position_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      position_source_articles: {
        Row: {
          article_id: string
          article_type: string | null
          chunk_count: number
          cited_by_position_doc: boolean
          content_chars: number
          ingested_at: string
          is_legislative_testimony: boolean
          mongo_id: string | null
          outlet: string | null
          published_date: string | null
          source_url: string | null
          stance_bearing: boolean
          title: string | null
          updated_at: string
        }
        Insert: {
          article_id: string
          article_type?: string | null
          chunk_count?: number
          cited_by_position_doc?: boolean
          content_chars?: number
          ingested_at?: string
          is_legislative_testimony?: boolean
          mongo_id?: string | null
          outlet?: string | null
          published_date?: string | null
          source_url?: string | null
          stance_bearing?: boolean
          title?: string | null
          updated_at?: string
        }
        Update: {
          article_id?: string
          article_type?: string | null
          chunk_count?: number
          cited_by_position_doc?: boolean
          content_chars?: number
          ingested_at?: string
          is_legislative_testimony?: boolean
          mongo_id?: string | null
          outlet?: string | null
          published_date?: string | null
          source_url?: string | null
          stance_bearing?: boolean
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          id: string
          name: string | null
          role: string | null
          setup_completed: boolean | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          id: string
          name?: string | null
          role?: string | null
          setup_completed?: boolean | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string | null
          role?: string | null
          setup_completed?: boolean | null
          updated_at?: string
        }
        Relationships: []
      }
      project_document_messages: {
        Row: {
          content: string
          created_at: string
          document_id: string
          id: string
          role: string
        }
        Insert: {
          content: string
          created_at?: string
          document_id: string
          id?: string
          role: string
        }
        Update: {
          content?: string
          created_at?: string
          document_id?: string
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_document_messages_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "project_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      project_document_versions: {
        Row: {
          change_description: string | null
          content: string
          created_at: string
          document_id: string
          id: string
          version_number: number
        }
        Insert: {
          change_description?: string | null
          content: string
          created_at?: string
          document_id: string
          id?: string
          version_number: number
        }
        Update: {
          change_description?: string | null
          content?: string
          created_at?: string
          document_id?: string
          id?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_document_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "project_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      project_documents: {
        Row: {
          content: string | null
          created_at: string
          current_version_index: number | null
          description: string | null
          id: string
          project_id: string
          status: string
          template_id: string | null
          title: string
          updated_at: string
          user_id: string
          word_count: number | null
        }
        Insert: {
          content?: string | null
          created_at?: string
          current_version_index?: number | null
          description?: string | null
          id?: string
          project_id: string
          status?: string
          template_id?: string | null
          title: string
          updated_at?: string
          user_id: string
          word_count?: number | null
        }
        Update: {
          content?: string | null
          created_at?: string
          current_version_index?: number | null
          description?: string | null
          id?: string
          project_id?: string
          status?: string
          template_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          word_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_files: {
        Row: {
          ai_text: string | null
          created_at: string
          id: string
          name: string
          project_id: string
          size: number
          storage_path: string
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          ai_text?: string | null
          created_at?: string
          id?: string
          name: string
          project_id: string
          size: number
          storage_path: string
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_text?: string | null
          created_at?: string
          id?: string
          name?: string
          project_id?: string
          size?: number
          storage_path?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_files_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_linked_documents: {
        Row: {
          act_name: string | null
          chapter: string | null
          description: string | null
          doc_id: string | null
          id: string
          link_scope: string
          linked_at: string
          project_id: string
          rule_end: string | null
          rule_start: string | null
          section_count: number | null
          section_number: string | null
          source_id: string
          source_type: string
          title: string
          user_id: string
        }
        Insert: {
          act_name?: string | null
          chapter?: string | null
          description?: string | null
          doc_id?: string | null
          id?: string
          link_scope?: string
          linked_at?: string
          project_id: string
          rule_end?: string | null
          rule_start?: string | null
          section_count?: number | null
          section_number?: string | null
          source_id: string
          source_type: string
          title: string
          user_id: string
        }
        Update: {
          act_name?: string | null
          chapter?: string | null
          description?: string | null
          doc_id?: string | null
          id?: string
          link_scope?: string
          linked_at?: string
          project_id?: string
          rule_end?: string | null
          rule_start?: string | null
          section_count?: number | null
          section_number?: string | null
          source_id?: string
          source_type?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_linked_documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_links: {
        Row: {
          added_at: string
          archive_id: string | null
          archive_status: string | null
          id: string
          project_id: string
          title: string
          url: string
          user_id: string
        }
        Insert: {
          added_at?: string
          archive_id?: string | null
          archive_status?: string | null
          id?: string
          project_id: string
          title: string
          url: string
          user_id: string
        }
        Update: {
          added_at?: string
          archive_id?: string | null
          archive_status?: string | null
          id?: string
          project_id?: string
          title?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_links_archive_id_fkey"
            columns: ["archive_id"]
            isOneToOne: false
            referencedRelation: "url_archives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_links_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_members: {
        Row: {
          added_at: string
          added_by: string
          id: string
          project_id: string
          user_id: string
        }
        Insert: {
          added_at?: string
          added_by: string
          id?: string
          project_id: string
          user_id: string
        }
        Update: {
          added_at?: string
          added_by?: string
          id?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_notes: {
        Row: {
          content: string | null
          created_at: string
          id: string
          project_id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          project_id: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          project_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_notes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          cover_image_url: string | null
          created_at: string
          description: string | null
          id: string
          starred: boolean
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          starred?: boolean
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          starred?: boolean
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quorum_position_history: {
        Row: {
          bill_id: string | null
          bill_number: string | null
          id: string
          ingested_at: string
          introduced_date: string | null
          issue_areas: string[]
          issues: string[]
          label: string | null
          label_tier: string
          notes: string | null
          package_id: string | null
          priority_raw: string | null
          quorum_id: number
          session: string | null
          source_files: string[]
          source_key: string
          source_link: string | null
          stance_raw: string | null
          status: string | null
          updated_at: string
        }
        Insert: {
          bill_id?: string | null
          bill_number?: string | null
          id?: string
          ingested_at?: string
          introduced_date?: string | null
          issue_areas?: string[]
          issues?: string[]
          label?: string | null
          label_tier: string
          notes?: string | null
          package_id?: string | null
          priority_raw?: string | null
          quorum_id: number
          session?: string | null
          source_files?: string[]
          source_key: string
          source_link?: string | null
          stance_raw?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          bill_id?: string | null
          bill_number?: string | null
          id?: string
          ingested_at?: string
          introduced_date?: string | null
          issue_areas?: string[]
          issues?: string[]
          label?: string | null
          label_tier?: string
          notes?: string | null
          package_id?: string | null
          priority_raw?: string | null
          quorum_id?: number
          session?: string | null
          source_files?: string[]
          source_key?: string
          source_link?: string | null
          stance_raw?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quorum_position_history_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      raw_scrape_docs: {
        Row: {
          created_at: string
          doc_key: string
          id: string
          payload: Json
          run_id: string
          scraped_at: string
          section_number: string | null
          source: string
        }
        Insert: {
          created_at?: string
          doc_key: string
          id?: string
          payload: Json
          run_id: string
          scraped_at?: string
          section_number?: string | null
          source: string
        }
        Update: {
          created_at?: string
          doc_key?: string
          id?: string
          payload?: Json
          run_id?: string
          scraped_at?: string
          section_number?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "raw_scrape_docs_run_fkey"
            columns: ["source", "run_id"]
            isOneToOne: false
            referencedRelation: "raw_scrape_runs"
            referencedColumns: ["source", "run_id"]
          },
        ]
      }
      raw_scrape_runs: {
        Row: {
          completed_at: string | null
          created_at: string
          doc_count: number
          id: string
          run_id: string
          source: string
          started_at: string
          stats: Json | null
          status: string
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          doc_count?: number
          id?: string
          run_id: string
          source: string
          started_at?: string
          stats?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          doc_count?: number
          id?: string
          run_id?: string
          source?: string
          started_at?: string
          stats?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      regulations: {
        Row: {
          created_at: string
          department: string
          description: string | null
          division: string
          effective: string | null
          filed: string | null
          id: string
          regulation_id: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          department: string
          description?: string | null
          division: string
          effective?: string | null
          filed?: string | null
          id?: string
          regulation_id: string
          status: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string
          description?: string | null
          division?: string
          effective?: string | null
          filed?: string | null
          id?: string
          regulation_id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      saved_regulations: {
        Row: {
          created_at: string
          id: string
          regulation_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          regulation_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          regulation_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_regulations_regulation_id_fkey"
            columns: ["regulation_id"]
            isOneToOne: false
            referencedRelation: "regulations"
            referencedColumns: ["id"]
          },
        ]
      }
      session_law_acts: {
        Row: {
          act_number: number
          act_title: string
          act_year: number
          approved_date: string | null
          content_hash: string | null
          created_at: string
          full_text: string
          id: string
          mcl_sections_cited: Json
          page_end: number | null
          page_start: number | null
          partial: boolean
          partial_reason: string
          session_type: string
          source: string
          updated_at: string
          volume_file: string
        }
        Insert: {
          act_number: number
          act_title?: string
          act_year: number
          approved_date?: string | null
          content_hash?: string | null
          created_at?: string
          full_text: string
          id?: string
          mcl_sections_cited?: Json
          page_end?: number | null
          page_start?: number | null
          partial?: boolean
          partial_reason?: string
          session_type?: string
          source?: string
          updated_at?: string
          volume_file?: string
        }
        Update: {
          act_number?: number
          act_title?: string
          act_year?: number
          approved_date?: string | null
          content_hash?: string | null
          created_at?: string
          full_text?: string
          id?: string
          mcl_sections_cited?: Json
          page_end?: number | null
          page_start?: number | null
          partial?: boolean
          partial_reason?: string
          session_type?: string
          source?: string
          updated_at?: string
          volume_file?: string
        }
        Relationships: []
      }
      sources: {
        Row: {
          created_at: string
          description: string | null
          id: string
          last_sync: string | null
          status: string
          title: string
          type: string | null
          update_frequency: string | null
          updated_at: string
          url: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          last_sync?: string | null
          status: string
          title: string
          type?: string | null
          update_frequency?: string | null
          updated_at?: string
          url?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          last_sync?: string | null
          status?: string
          title?: string
          type?: string | null
          update_frequency?: string | null
          updated_at?: string
          url?: string | null
        }
        Relationships: []
      }
      task_outcomes: {
        Row: {
          citations: Json
          created_at: string
          document_payload: Json | null
          id: string
          input_snapshot: Json
          project_id: string
          resources_payload: Json | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          summary: string
          task_id: string
          task_run_id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          citations?: Json
          created_at?: string
          document_payload?: Json | null
          id?: string
          input_snapshot?: Json
          project_id: string
          resources_payload?: Json | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          summary?: string
          task_id: string
          task_run_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          citations?: Json
          created_at?: string
          document_payload?: Json | null
          id?: string
          input_snapshot?: Json
          project_id?: string
          resources_payload?: Json | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          summary?: string
          task_id?: string
          task_run_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "task_outcomes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_outcomes_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_outcomes_task_run_id_fkey"
            columns: ["task_run_id"]
            isOneToOne: false
            referencedRelation: "task_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      task_runs: {
        Row: {
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          project_id: string
          started_at: string | null
          status: string
          task_id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          project_id: string
          started_at?: string | null
          status: string
          task_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          project_id?: string
          started_at?: string | null
          status?: string
          task_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "task_runs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_runs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          created_at: string
          document_prompt_template_id: string | null
          id: string
          is_recurring: boolean
          last_run_at: string | null
          name: string
          next_run_at: string | null
          output_instructions: string | null
          project_id: string
          prompt: string
          recurrence: string | null
          status: string
          type: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          document_prompt_template_id?: string | null
          id?: string
          is_recurring?: boolean
          last_run_at?: string | null
          name: string
          next_run_at?: string | null
          output_instructions?: string | null
          project_id: string
          prompt: string
          recurrence?: string | null
          status?: string
          type: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          document_prompt_template_id?: string | null
          id?: string
          is_recurring?: boolean
          last_run_at?: string | null
          name?: string
          next_run_at?: string | null
          output_instructions?: string | null
          project_id?: string
          prompt?: string
          recurrence?: string | null
          status?: string
          type?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      url_archives: {
        Row: {
          archived_at: string
          author: string | null
          created_at: string
          description: string | null
          id: string
          original_url: string
          project_id: string | null
          published_date: string | null
          storage_path: string
          title: string | null
          user_id: string
        }
        Insert: {
          archived_at?: string
          author?: string | null
          created_at?: string
          description?: string | null
          id?: string
          original_url: string
          project_id?: string | null
          published_date?: string | null
          storage_path: string
          title?: string | null
          user_id: string
        }
        Update: {
          archived_at?: string
          author?: string | null
          created_at?: string
          description?: string | null
          id?: string
          original_url?: string
          project_id?: string | null
          published_date?: string | null
          storage_path?: string
          title?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_agents: {
        Row: {
          based_on_agent_id: string | null
          created_at: string
          description: string | null
          id: string
          is_public: boolean | null
          name: string
          status: string
          system_prompt: string
          training_data: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          based_on_agent_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean | null
          name: string
          status?: string
          system_prompt: string
          training_data?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          based_on_agent_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean | null
          name?: string
          status?: string
          system_prompt?: string
          training_data?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_agents_based_on_agent_id_fkey"
            columns: ["based_on_agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      legislative_cycles: {
        Row: {
          bill_count: number | null
          legislative_cycle: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      bill_relevance_topic_counts: {
        Args: never
        Returns: {
          bill_count: number
          website_topic: string
        }[]
      }
      can_access_bill_tracker: { Args: { _user_id: string }; Returns: boolean }
      claim_due_recurring_tasks: {
        Args: { p_limit: number }
        Returns: {
          id: string
          project_id: string
          recurrence: string
          user_id: string
        }[]
      }
      get_user_roles: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_project_member: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      refresh_bill_document_search: {
        Args: { p_bill_ids?: string[]; p_cycle?: string }
        Returns: number
      }
      refresh_fiscal_agency_analysis_search: {
        Args: { p_ids: string[] }
        Returns: number
      }
      search_bill_documents: {
        Args: {
          bill_types?: string[]
          cycle?: string
          max_rows?: number
          q: string
        }
        Returns: {
          bill_document_id: string
          bill_id: string
          bill_number: string
          bill_type: string
          file_url: string
          legislative_cycle: string
          rank: number
          snippet: string
          status: string
          title: string
        }[]
      }
      search_fiscal_agency_analyses: {
        Args: { max_rows?: number; q: string }
        Returns: {
          agency: string
          file_url: string
          id: string
          rank: number
          session: string
          snippet: string
          title: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "user" | "bill_tracker"
      highlight_color: "green" | "blue" | "red" | "purple" | "yellow"
      highlight_source_type: "document" | "conversation"
      idea_status:
        | "new"
        | "under_review"
        | "planned"
        | "in_progress"
        | "completed"
        | "declined"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user", "bill_tracker"],
      highlight_color: ["green", "blue", "red", "purple", "yellow"],
      highlight_source_type: ["document", "conversation"],
      idea_status: [
        "new",
        "under_review",
        "planned",
        "in_progress",
        "completed",
        "declined",
      ],
    },
  },
} as const
