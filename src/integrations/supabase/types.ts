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
    PostgrestVersion: "12.2.12 (cd3cf9e)"
  }
  public: {
    Tables: {
      agent_conversations: {
        Row: {
          agent_id: string | null
          conversation_url: string | null
          created_at: string
          external_conversation_id: string | null
          id: string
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
      bill_notes: {
        Row: {
          author_id: string | null
          bill_id: string
          content: string
          created_at: string
          id: string
          updated_at: string
        }
        Insert: {
          author_id?: string | null
          bill_id: string
          content: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          bill_id?: string
          content?: string
          created_at?: string
          id?: string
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
      mcpp_positions: {
        Row: {
          bill_id: string
          director_assignment: string | null
          id: string
          is_published: boolean
          position: string | null
          priority: string | null
          set_at: string
          set_by: string | null
          updated_at: string
        }
        Insert: {
          bill_id: string
          director_assignment?: string | null
          id?: string
          is_published?: boolean
          position?: string | null
          priority?: string | null
          set_at?: string
          set_by?: string | null
          updated_at?: string
        }
        Update: {
          bill_id?: string
          director_assignment?: string | null
          id?: string
          is_published?: boolean
          position?: string | null
          priority?: string | null
          set_at?: string
          set_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcpp_positions_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: true
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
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
          bill_count: number
          legislative_cycle: string
        }
        Relationships: []
      }
    }
    Functions: {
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
    }
    Enums: {
      app_role: "admin" | "user"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "user"],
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
