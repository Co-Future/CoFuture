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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_answer_cache: {
        Row: {
          created_at: string
          key: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
          payload: NonNullable<Json>
        }
        Update: {
          created_at?: string
          key?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          created_at: string
          id: number
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          kind: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: never
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      analyses: {
        Row: {
          covered_count: number
          created_at: string
          duration_ms: number | null
          id: string
          job_id: string | null
          map: NonNullable<Json>
          model: string
          prompt_version: string
          provider: string
          response_count: number
          round_id: string
        }
        ComputedFields: never
        Insert: {
          covered_count: number
          created_at?: string
          duration_ms?: number | null
          id?: string
          job_id?: string | null
          map: NonNullable<Json>
          model: string
          prompt_version: string
          provider: string
          response_count: number
          round_id: string
        }
        Update: {
          covered_count?: number
          created_at?: string
          duration_ms?: number | null
          id?: string
          job_id?: string | null
          map?: NonNullable<Json>
          model?: string
          prompt_version?: string
          provider?: string
          response_count?: number
          round_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "analyses_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "analysis_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analyses_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: true
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      analysis_job_details: {
        Row: {
          created_at: string
          job_id: string
          raw: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          job_id: string
          raw: NonNullable<Json>
        }
        Update: {
          created_at?: string
          job_id?: string
          raw?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "analysis_job_details_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "analysis_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      analysis_jobs: {
        Row: {
          attempts: number
          created_at: string
          created_by: string | null
          error: string | null
          id: string
          kind: Database["public"]["Enums"]["job_kind"]
          locked_at: string | null
          payload: NonNullable<Json>
          result: Json | null
          round_id: string | null
          status: Database["public"]["Enums"]["job_status"]
          team_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          kind: Database["public"]["Enums"]["job_kind"]
          locked_at?: string | null
          payload?: NonNullable<Json>
          result?: Json | null
          round_id?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          team_id?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["job_kind"]
          locked_at?: string | null
          payload?: NonNullable<Json>
          result?: Json | null
          round_id?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          team_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "analysis_jobs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analysis_jobs_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analysis_jobs_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      anonymous_answers: {
        Row: {
          body: string
          choice: number[] | null
          comment: string | null
          id: string
          question_id: string
          source_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          choice?: number[] | null
          comment?: string | null
          id?: string
          question_id: string
          source_id: string
        }
        Update: {
          body?: string
          choice?: number[] | null
          comment?: string | null
          id?: string
          question_id?: string
          source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "anonymous_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "round_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_authors: {
        Row: {
          author_hash: string
          channel_id: string
          label: string
        }
        ComputedFields: never
        Insert: {
          author_hash: string
          channel_id: string
          label: string
        }
        Update: {
          author_hash?: string
          channel_id?: string
          label?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_authors_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_channels: {
        Row: {
          active: boolean
          approved_at: string
          approved_by: string | null
          channel_id: string
          id: string
          name: string
          processed_at: string | null
          provider: string
          team_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          approved_at?: string
          approved_by?: string | null
          channel_id: string
          id?: string
          name: string
          processed_at?: string | null
          provider?: string
          team_id: string
          workspace_id: string
        }
        Update: {
          active?: boolean
          approved_at?: string
          approved_by?: string | null
          channel_id?: string
          id?: string
          name?: string
          processed_at?: string | null
          provider?: string
          team_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_channels_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_channels_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_findings: {
        Row: {
          body: string
          channel_id: string
          created_at: string
          due: string | null
          id: string
          kind: Database["public"]["Enums"]["chat_finding_kind"]
          literal: boolean
          model: string | null
          owner: string | null
          prompt_version: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source_ts: string[]
          status: Database["public"]["Enums"]["chat_finding_status"]
        }
        ComputedFields: never
        Insert: {
          body: string
          channel_id: string
          created_at?: string
          due?: string | null
          id?: string
          kind: Database["public"]["Enums"]["chat_finding_kind"]
          literal?: boolean
          model?: string | null
          owner?: string | null
          prompt_version?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_ts: string[]
          status?: Database["public"]["Enums"]["chat_finding_status"]
        }
        Update: {
          body?: string
          channel_id?: string
          created_at?: string
          due?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["chat_finding_kind"]
          literal?: boolean
          model?: string | null
          owner?: string | null
          prompt_version?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_ts?: string[]
          status?: Database["public"]["Enums"]["chat_finding_status"]
        }
        Relationships: [
          {
            foreignKeyName: "chat_findings_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_findings_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          author_label: string
          body: string
          channel_id: string
          external_ts: string
          id: string
          posted_at: string
          processed_at: string | null
          received_at: string
        }
        ComputedFields: never
        Insert: {
          author_label: string
          body: string
          channel_id: string
          external_ts: string
          id?: string
          posted_at: string
          processed_at?: string | null
          received_at?: string
        }
        Update: {
          author_label?: string
          body?: string
          channel_id?: string
          external_ts?: string
          id?: string
          posted_at?: string
          processed_at?: string | null
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_events: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          kind: string
          organization_id: string
          request_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          kind: string
          organization_id: string
          request_id?: string | null
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          kind?: string
          organization_id?: string
          request_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "customer_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_requests: {
        Row: {
          body: string
          category: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          organization_id: string
          source: string
          status: string
          summary: string | null
          team_id: string | null
          title: string
          updated_at: string
          urgency: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          organization_id: string
          source?: string
          status?: string
          summary?: string | null
          team_id?: string | null
          title: string
          updated_at?: string
          urgency?: string
        }
        Update: {
          body?: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          organization_id?: string
          source?: string
          status?: string
          summary?: string | null
          team_id?: string | null
          title?: string
          updated_at?: string
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_requests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_requests_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_summaries: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string
          event_count: number
          model: string | null
          open_items: NonNullable<Json>
          organization_id: string
          points: NonNullable<Json>
          prompt_version: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id: string
          event_count?: number
          model?: string | null
          open_items?: NonNullable<Json>
          organization_id: string
          points?: NonNullable<Json>
          prompt_version?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string
          event_count?: number
          model?: string | null
          open_items?: NonNullable<Json>
          organization_id?: string
          points?: NonNullable<Json>
          prompt_version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_summaries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_summaries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_summaries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          contact_name: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          organization_id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          organization_id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          organization_id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      decision_reads: {
        Row: {
          decision_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          decision_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          decision_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "decision_reads_decision_id_fkey"
            columns: ["decision_id"]
            isOneToOne: false
            referencedRelation: "decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decision_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      decisions: {
        Row: {
          answered_count: number | null
          asked_count: number | null
          body: string
          cluster_refs: number[]
          created_at: string
          decided_by: string | null
          id: string
          is_anonymous: boolean | null
          majority: Database["public"]["Enums"]["majority_rule"] | null
          path: Database["public"]["Enums"]["round_form"] | null
          quorum_percent: number | null
          rationale: string
          round_id: string
          team_id: string
          votes_abstain: number | null
          votes_no: number | null
          votes_yes: number | null
        }
        ComputedFields: never
        Insert: {
          answered_count?: number | null
          asked_count?: number | null
          body: string
          cluster_refs?: number[]
          created_at?: string
          decided_by?: string | null
          id?: string
          is_anonymous?: boolean | null
          majority?: Database["public"]["Enums"]["majority_rule"] | null
          path?: Database["public"]["Enums"]["round_form"] | null
          quorum_percent?: number | null
          rationale: string
          round_id: string
          team_id: string
          votes_abstain?: number | null
          votes_no?: number | null
          votes_yes?: number | null
        }
        Update: {
          answered_count?: number | null
          asked_count?: number | null
          body?: string
          cluster_refs?: number[]
          created_at?: string
          decided_by?: string | null
          id?: string
          is_anonymous?: boolean | null
          majority?: Database["public"]["Enums"]["majority_rule"] | null
          path?: Database["public"]["Enums"]["round_form"] | null
          quorum_percent?: number | null
          rationale?: string
          round_id?: string
          team_id?: string
          votes_abstain?: number | null
          votes_no?: number | null
          votes_yes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "decisions_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decisions_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: true
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decisions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_briefings: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          team_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          team_id: string
          title: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          team_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_briefings_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_briefings_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_bundles: {
        Row: {
          created_at: string
          groups: NonNullable<Json>
          model: string | null
          prompt_version: string | null
          provider: string | null
          team_id: string
          thread_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          groups?: NonNullable<Json>
          model?: string | null
          prompt_version?: string | null
          provider?: string | null
          team_id: string
          thread_count?: number
        }
        Update: {
          created_at?: string
          groups?: NonNullable<Json>
          model?: string | null
          prompt_version?: string | null
          provider?: string | null
          team_id?: string
          thread_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "feedback_bundles_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_owners: {
        Row: {
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          thread_id: string
          user_id: string
        }
        Update: {
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_owners_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: true
            referencedRelation: "feedback_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_owners_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_replies: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          thread_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_replies_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_replies_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "feedback_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_threads: {
        Row: {
          answered_at: string | null
          author_id: string | null
          body: string
          briefing_id: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["feedback_kind"]
          status: Database["public"]["Enums"]["feedback_status"]
          team_id: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          author_id?: string | null
          body: string
          briefing_id?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["feedback_kind"]
          status?: Database["public"]["Enums"]["feedback_status"]
          team_id: string
        }
        Update: {
          answered_at?: string | null
          author_id?: string | null
          body?: string
          briefing_id?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["feedback_kind"]
          status?: Database["public"]["Enums"]["feedback_status"]
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_threads_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_threads_briefing_id_fkey"
            columns: ["briefing_id"]
            isOneToOne: false
            referencedRelation: "feedback_briefings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_threads_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          organization_id: string
          token_hash: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          organization_id: string
          token_hash: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          organization_id?: string
          token_hash?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_items: {
        Row: {
          cluster_index: number | null
          cluster_kind: string | null
          content: string
          created_at: string
          decision_id: string | null
          embed_attempts: number
          embed_locked_at: string | null
          embedding: string | null
          embedding_model: string | null
          feedback_thread_id: string | null
          id: string
          kind: Database["public"]["Enums"]["knowledge_kind"]
          organization_id: string | null
          question: string
          question_id: string | null
          round_id: string | null
          search: unknown
          team_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          cluster_index?: number | null
          cluster_kind?: string | null
          content: string
          created_at?: string
          decision_id?: string | null
          embed_attempts?: number
          embed_locked_at?: string | null
          embedding?: string | null
          embedding_model?: string | null
          feedback_thread_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["knowledge_kind"]
          organization_id?: string | null
          question: string
          question_id?: string | null
          round_id?: string | null
          search?: never
          team_id: string
          title: string
        }
        Update: {
          cluster_index?: number | null
          cluster_kind?: string | null
          content?: string
          created_at?: string
          decision_id?: string | null
          embed_attempts?: number
          embed_locked_at?: string | null
          embedding?: string | null
          embedding_model?: string | null
          feedback_thread_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["knowledge_kind"]
          organization_id?: string | null
          question?: string
          question_id?: string | null
          round_id?: string | null
          search?: never
          team_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_items_decision_id_fkey"
            columns: ["decision_id"]
            isOneToOne: false
            referencedRelation: "decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_items_feedback_thread_id_fkey"
            columns: ["feedback_thread_id"]
            isOneToOne: false
            referencedRelation: "feedback_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_items_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "round_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_items_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_items_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_agenda_items: {
        Row: {
          added_by: string | null
          body: string
          created_at: string
          id: string
          meeting_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          body: string
          created_at?: string
          id?: string
          meeting_id: string
        }
        Update: {
          added_by?: string | null
          body?: string
          created_at?: string
          id?: string
          meeting_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_agenda_items_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_agenda_items_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          created_at: string
          created_by: string | null
          duration_seconds: number | null
          error: string | null
          id: string
          model: string | null
          processed_at: string | null
          prompt_version: string | null
          protocol: Json | null
          scheduled_at: string | null
          status: string
          team_id: string
          title: string
          transcript: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          duration_seconds?: number | null
          error?: string | null
          id?: string
          model?: string | null
          processed_at?: string | null
          prompt_version?: string | null
          protocol?: Json | null
          scheduled_at?: string | null
          status?: string
          team_id: string
          title: string
          transcript?: Json | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          duration_seconds?: number | null
          error?: string | null
          id?: string
          model?: string | null
          processed_at?: string | null
          prompt_version?: string | null
          protocol?: Json | null
          scheduled_at?: string | null
          status?: string
          team_id?: string
          title?: string
          transcript?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "meetings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetings_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      mood_checks: {
        Row: {
          active: boolean
          cadence: Database["public"]["Enums"]["mood_cadence"]
          created_by: string | null
          duration_days: number
          next_run_at: string | null
          paused_reason: string | null
          question: string
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          cadence?: Database["public"]["Enums"]["mood_cadence"]
          created_by?: string | null
          duration_days?: number
          next_run_at?: string | null
          paused_reason?: string | null
          question?: string
          team_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          cadence?: Database["public"]["Enums"]["mood_cadence"]
          created_by?: string | null
          duration_days?: number
          next_run_at?: string | null
          paused_reason?: string | null
          question?: string
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mood_checks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mood_checks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          link: string
          read_at: string | null
          ref_id: string
          team_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind: string
          link: string
          read_at?: string | null
          ref_id: string
          team_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string
          read_at?: string | null
          ref_id?: string
          team_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_invitations: {
        Row: {
          created_at: string
          id: string
          invited_by: string | null
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          team_ids: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invited_by?: string | null
          organization_id: string
          role?: Database["public"]["Enums"]["org_role"]
          team_ids?: string[]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_by?: string | null
          organization_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          team_ids?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_invitations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          joined_at: string
          managed: boolean
          organization_id: string
          role: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          managed?: boolean
          organization_id: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id: string
        }
        Update: {
          joined_at?: string
          managed?: boolean
          organization_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          language: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          id: string
          language?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          language?: string
        }
        Relationships: []
      }
      response_answers: {
        Row: {
          body: string
          choice: number[] | null
          comment: string | null
          id: string
          question_id: string
          response_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          choice?: number[] | null
          comment?: string | null
          id?: string
          question_id: string
          response_id: string
          updated_at?: string
        }
        Update: {
          body?: string
          choice?: number[] | null
          comment?: string | null
          id?: string
          question_id?: string
          response_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "response_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "round_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "response_answers_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "responses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "response_answers_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "round_responses"
            referencedColumns: ["id"]
          },
        ]
      }
      responses: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          pseudonym: string
          round_id: string
          source: Database["public"]["Enums"]["response_source"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          body: string
          created_at?: string
          id?: string
          pseudonym?: string
          round_id: string
          source?: Database["public"]["Enums"]["response_source"]
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          pseudonym?: string
          round_id?: string
          source?: Database["public"]["Enums"]["response_source"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "responses_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "responses_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      round_clarifications: {
        Row: {
          answer: string | null
          answered_at: string | null
          answered_by: string | null
          author_id: string
          body: string
          created_at: string
          id: string
          question_id: string | null
          round_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          author_id?: string
          body: string
          created_at?: string
          id?: string
          question_id?: string | null
          round_id: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          question_id?: string | null
          round_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_clarifications_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_clarifications_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_clarifications_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "round_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_clarifications_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      round_findings: {
        Row: {
          basis: string
          created_at: string
          details: NonNullable<Json>
          id: string
          kind: string
          model: string | null
          position: number
          prompt_version: string | null
          question_id: string
          quote: string | null
          round_id: string
          severity: string
          source_ids: string[]
          title: string
        }
        ComputedFields: never
        Insert: {
          basis: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          kind: string
          model?: string | null
          position?: number
          prompt_version?: string | null
          question_id: string
          quote?: string | null
          round_id: string
          severity?: string
          source_ids: string[]
          title: string
        }
        Update: {
          basis?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          kind?: string
          model?: string | null
          position?: number
          prompt_version?: string | null
          question_id?: string
          quote?: string | null
          round_id?: string
          severity?: string
          source_ids?: string[]
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_findings_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "round_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_findings_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      round_question_asked: {
        Row: {
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          question_id: string
          user_id: string
        }
        Update: {
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_question_asked_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "round_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_question_asked_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      round_question_targets: {
        Row: {
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          question_id: string
          user_id: string
        }
        Update: {
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_question_targets_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "round_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_question_targets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      round_questions: {
        Row: {
          answer_type: Database["public"]["Enums"]["answer_type"]
          answered_count: number | null
          asked_count: number | null
          asks_starter: boolean
          body: string
          created_at: string
          id: string
          option_counts: number[] | null
          options: string[]
          position: number
          round_id: string
          targeted: boolean
        }
        ComputedFields: never
        Insert: {
          answer_type?: Database["public"]["Enums"]["answer_type"]
          answered_count?: number | null
          asked_count?: number | null
          asks_starter?: boolean
          body: string
          created_at?: string
          id?: string
          option_counts?: number[] | null
          options?: string[]
          position: number
          round_id: string
          targeted?: boolean
        }
        Update: {
          answer_type?: Database["public"]["Enums"]["answer_type"]
          answered_count?: number | null
          asked_count?: number | null
          asks_starter?: boolean
          body?: string
          created_at?: string
          id?: string
          option_counts?: number[] | null
          options?: string[]
          position?: number
          round_id?: string
          targeted?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "round_questions_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      rounds: {
        Row: {
          analysis_mode: string
          anonymous: boolean
          answered_count: number | null
          asked_count: number | null
          closed_at: string | null
          context: string | null
          created_at: string
          created_by: string | null
          deadline: string | null
          form: Database["public"]["Enums"]["round_form"]
          id: string
          is_anonymous: boolean
          is_mood_check: boolean
          is_status_round: boolean
          majority: Database["public"]["Enums"]["majority_rule"] | null
          parent_round_id: string | null
          question: string
          quorum_percent: number | null
          status: Database["public"]["Enums"]["round_status"]
          team_id: string
          vote_accepted: boolean | null
        }
        ComputedFields: never
        Insert: {
          analysis_mode?: string
          anonymous?: boolean
          answered_count?: number | null
          asked_count?: number | null
          closed_at?: string | null
          context?: string | null
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          form?: Database["public"]["Enums"]["round_form"]
          id?: string
          is_anonymous?: boolean
          is_mood_check?: boolean
          is_status_round?: boolean
          majority?: Database["public"]["Enums"]["majority_rule"] | null
          parent_round_id?: string | null
          question: string
          quorum_percent?: number | null
          status?: Database["public"]["Enums"]["round_status"]
          team_id: string
          vote_accepted?: boolean | null
        }
        Update: {
          analysis_mode?: string
          anonymous?: boolean
          answered_count?: number | null
          asked_count?: number | null
          closed_at?: string | null
          context?: string | null
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          form?: Database["public"]["Enums"]["round_form"]
          id?: string
          is_anonymous?: boolean
          is_mood_check?: boolean
          is_status_round?: boolean
          majority?: Database["public"]["Enums"]["majority_rule"] | null
          parent_round_id?: string | null
          question?: string
          quorum_percent?: number | null
          status?: Database["public"]["Enums"]["round_status"]
          team_id?: string
          vote_accepted?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "rounds_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rounds_parent_round_id_fkey"
            columns: ["parent_round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rounds_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      status_checks: {
        Row: {
          active: boolean
          created_by: string | null
          duration_hours: number
          next_run_at: string | null
          paused_reason: string | null
          questions: string[]
          start_time: string
          team_id: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_by?: string | null
          duration_hours?: number
          next_run_at?: string | null
          paused_reason?: string | null
          questions?: string[]
          start_time?: string
          team_id: string
          updated_at?: string
          weekday?: number
        }
        Update: {
          active?: boolean
          created_by?: string | null
          duration_hours?: number
          next_run_at?: string | null
          paused_reason?: string | null
          questions?: string[]
          start_time?: string
          team_id?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "status_checks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "status_checks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      status_reports: {
        Row: {
          blockers: NonNullable<Json>
          created_at: string
          model: string | null
          progress: NonNullable<Json>
          prompt_version: string | null
          round_id: string
          tasks: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          blockers?: NonNullable<Json>
          created_at?: string
          model?: string | null
          progress?: NonNullable<Json>
          prompt_version?: string | null
          round_id: string
          tasks?: NonNullable<Json>
        }
        Update: {
          blockers?: NonNullable<Json>
          created_at?: string
          model?: string | null
          progress?: NonNullable<Json>
          prompt_version?: string | null
          round_id?: string
          tasks?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "status_reports_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: true
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          joined_at: string
          role: Database["public"]["Enums"]["team_role"]
          show_real_name: boolean
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          role?: Database["public"]["Enums"]["team_role"]
          show_real_name?: boolean
          team_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          role?: Database["public"]["Enums"]["team_role"]
          show_real_name?: boolean
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          organization_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          organization_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teams_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      text_translations: {
        Row: {
          created_at: string
          language: string
          model: string | null
          prompt_version: string | null
          source_hash: string
          text: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          language: string
          model?: string | null
          prompt_version?: string | null
          source_hash: string
          text: string
        }
        Update: {
          created_at?: string
          language?: string
          model?: string | null
          prompt_version?: string | null
          source_hash?: string
          text?: string
        }
        Relationships: []
      }
      web_forms: {
        Row: {
          active: boolean
          categories: string[]
          created_by: string | null
          default_team_id: string | null
          intro: string | null
          organization_id: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          categories?: string[]
          created_by?: string | null
          default_team_id?: string | null
          intro?: string | null
          organization_id: string
          token?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          categories?: string[]
          created_by?: string | null
          default_team_id?: string | null
          intro?: string | null
          organization_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "web_forms_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_forms_default_team_id_fkey"
            columns: ["default_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_forms_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      web_request_log: {
        Row: {
          client_hash: string
          created_at: string
          id: number
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          client_hash: string
          created_at?: string
          id?: never
          organization_id: string
        }
        Update: {
          client_hash?: string
          created_at?: string
          id?: never
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "web_request_log_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      round_answers: {
        Row: {
          author_name: string | null
          body: string | null
          choice: number[] | null
          comment: string | null
          id: string | null
          is_own: boolean | null
          pseudonym: string | null
          question_id: string | null
          round_id: string | null
          source: Database["public"]["Enums"]["response_source"] | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "response_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "round_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_questions_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      round_clarifications_public: {
        Row: {
          answer: string | null
          answered_at: string | null
          author_name: string | null
          body: string | null
          created_at: string | null
          id: string | null
          is_own: boolean | null
          question_id: string | null
          round_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "round_clarifications_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "round_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_clarifications_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      round_responses: {
        Row: {
          body: string | null
          created_at: string | null
          display_name: string | null
          id: string | null
          is_own: boolean | null
          pseudonym: string | null
          round_id: string | null
          source: Database["public"]["Enums"]["response_source"] | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "responses_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_organization_invitation: {
        Args: { p_invitation_id: string }
        Returns: string
      }
      add_team_member: {
        Args: { p_team_id: string; p_user_id: string }
        Returns: string
      }
      add_team_member_by_email: {
        Args: { p_email: string; p_team_id: string }
        Returns: string
      }
      anonymity_threshold: { Args: Record<PropertyKey, never>; Returns: number }
      anonymous_round_answers: {
        Args: { p_round_id: string }
        Returns: {
          body: string
          choice: number[]
          comment: string
          question_id: string
          source_id: string
        }[]
      }
      answer_clarification: {
        Args: { p_answer: string; p_id: string }
        Returns: undefined
      }
      approve_chat_channel: {
        Args: {
          p_channel_id: string
          p_name: string
          p_team_id: string
          p_workspace_id: string
        }
        Returns: string
      }
      can_see_decision: { Args: { p_round_id: string }; Returns: boolean }
      can_see_knowledge: {
        Args: {
          p_kind: Database["public"]["Enums"]["knowledge_kind"]
          p_question_id: string
          p_round_id: string
        }
        Returns: boolean
      }
      can_see_question: { Args: { p_question_id: string }; Returns: boolean }
      can_see_round: { Args: { p_round_id: string }; Returns: boolean }
      chat_author_label: {
        Args: { p_author_hash: string; p_channel_id: string }
        Returns: string
      }
      claim_jobs: {
        Args: {
          p_job_id?: string
          p_kind: Database["public"]["Enums"]["job_kind"]
          p_limit?: number
        }
        Returns: {
          attempts: number
          created_at: string
          created_by: string | null
          error: string | null
          id: string
          kind: Database["public"]["Enums"]["job_kind"]
          locked_at: string | null
          payload: NonNullable<Json>
          result: Json | null
          round_id: string | null
          status: Database["public"]["Enums"]["job_status"]
          team_id: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "analysis_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_knowledge_items: {
        Args: { p_limit?: number; p_model?: string }
        Returns: {
          content: string
          id: string
          kind: Database["public"]["Enums"]["knowledge_kind"]
          question: string
          title: string
        }[]
      }
      close_expired_rounds: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      create_briefing: {
        Args: { p_body: string; p_team_id: string; p_title: string }
        Returns: string
      }
      create_exchange: {
        Args: {
          p_context?: string
          p_deadline?: string
          p_parent_round_id?: string
          p_questions: Json
          p_team_id: string
        }
        Returns: string
      }
      create_feedback: {
        Args: {
          p_anonymous?: boolean
          p_body: string
          p_briefing_id?: string
          p_kind?: Database["public"]["Enums"]["feedback_kind"]
          p_team_id: string
        }
        Returns: string
      }
      create_organization: {
        Args: { p_name: string }
        Returns: {
          created_at: string
          created_by: string | null
          id: string
          name: string
        }
        SetofOptions: {
          from: "*"
          to: "organizations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_round: {
        Args: {
          p_anonymous?: boolean
          p_context?: string
          p_deadline?: string
          p_form: Database["public"]["Enums"]["round_form"]
          p_majority?: Database["public"]["Enums"]["majority_rule"]
          p_parent_round_id?: string
          p_questions: Json
          p_quorum_percent?: number
          p_team_id: string
        }
        Returns: string
      }
      create_team: {
        Args: { p_name: string; p_organization_id?: string }
        Returns: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          organization_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "teams"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decide_round: {
        Args: {
          p_body: string
          p_cluster_refs?: number[]
          p_rationale: string
          p_round_id: string
        }
        Returns: {
          answered_count: number | null
          asked_count: number | null
          body: string
          cluster_refs: number[]
          created_at: string
          decided_by: string | null
          id: string
          is_anonymous: boolean | null
          majority: Database["public"]["Enums"]["majority_rule"] | null
          path: Database["public"]["Enums"]["round_form"] | null
          quorum_percent: number | null
          rationale: string
          round_id: string
          team_id: string
          votes_abstain: number | null
          votes_no: number | null
          votes_yes: number | null
        }
        SetofOptions: {
          from: "*"
          to: "decisions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      decision_read_count: {
        Args: { p_decision_id: string }
        Returns: {
          member_count: number
          read_count: number
        }[]
      }
      decision_visible_to: {
        Args: { p_round_id: string; p_user_id: string }
        Returns: boolean
      }
      delete_briefing: { Args: { p_briefing_id: string }; Returns: undefined }
      delete_feedback: { Args: { p_thread_id: string }; Returns: undefined }
      delete_organization: { Args: { p_org_id: string }; Returns: undefined }
      delete_organization_invitation: {
        Args: { p_invitation_id: string }
        Returns: undefined
      }
      delete_team: { Args: { p_team_id: string }; Returns: undefined }
      find_user_id_by_email: { Args: { p_email: string }; Returns: string }
      form_label: {
        Args: { p_form: Database["public"]["Enums"]["round_form"] }
        Returns: string
      }
      invite_to_organization: {
        Args: {
          p_email: string
          p_org_id: string
          p_role?: Database["public"]["Enums"]["org_role"]
          p_team_ids?: string[]
        }
        Returns: string
      }
      is_guest_for_team: { Args: { p_team_id: string }; Returns: boolean }
      is_org_admin: { Args: { p_org_id: string }; Returns: boolean }
      is_org_member: { Args: { p_org_id: string }; Returns: boolean }
      is_org_staff: { Args: { p_org_id: string }; Returns: boolean }
      is_team_lead: { Args: { p_team_id: string }; Returns: boolean }
      is_team_member: { Args: { p_team_id: string }; Returns: boolean }
      leads_team: { Args: { p_team_id: string }; Returns: boolean }
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number }
      mood_interval: {
        Args: { p_cadence: Database["public"]["Enums"]["mood_cadence"] }
        Returns: string
      }
      my_organization_invitations: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          invited_by_name: string
          organization_id: string
          organization_name: string
          role: Database["public"]["Enums"]["org_role"]
          team_names: string[]
        }[]
      }
      my_waiting_rounds: { Args: Record<PropertyKey, never>; Returns: string[] }
      notify: {
        Args: {
          p_body: string
          p_kind: string
          p_link: string
          p_ref_id: string
          p_team_id: string
          p_title: string
          p_user_id: string
        }
        Returns: undefined
      }
      notify_deadlines: { Args: Record<PropertyKey, never>; Returns: number }
      organization_invitations_list: {
        Args: { p_org_id: string }
        Returns: {
          created_at: string
          display_name: string
          email: string
          id: string
          role: Database["public"]["Enums"]["org_role"]
          team_names: string[]
          user_id: string
        }[]
      }
      organization_people: {
        Args: { p_org_id: string }
        Returns: {
          display_name: string
          email: string
          joined_at: string
          managed: boolean
          pending: boolean
          role: Database["public"]["Enums"]["org_role"]
          user_id: string
        }[]
      }
      person_can_see_round: {
        Args: { p_round_id: string; p_user_id: string }
        Returns: boolean
      }
      purge_ai_budget: { Args: Record<PropertyKey, never>; Returns: undefined }
      purge_notifications: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      purge_test_users: {
        Args: { p_older_than?: string; p_run?: string }
        Returns: number
      }
      question_is_for_me: { Args: { p_question_id: string }; Returns: boolean }
      queue_meeting_recording: {
        Args: { p_meeting_id: string; p_mime: string; p_path: string }
        Returns: string
      }
      remove_organization_member: {
        Args: { p_org_id: string; p_user_id: string }
        Returns: undefined
      }
      reply_feedback: {
        Args: { p_body: string; p_thread_id: string }
        Returns: string
      }
      request_status_label: { Args: { p_status: string }; Returns: string }
      review_chat_finding: {
        Args: {
          p_finding_id: string
          p_status: Database["public"]["Enums"]["chat_finding_status"]
        }
        Returns: undefined
      }
      round_accepts_answers: { Args: { p_round_id: string }; Returns: boolean }
      round_analysis: {
        Args: { p_round_id: string }
        Returns: {
          created_at: string
          map: Json
          model: string
          prompt_version: string
        }[]
      }
      round_has_hidden_questions: {
        Args: { p_round_id: string }
        Returns: boolean
      }
      round_participation: {
        Args: { p_round_ids: string[] }
        Returns: {
          answered: number
          asked: number
          round_id: string
        }[]
      }
      round_response_count: { Args: { p_round_id: string }; Returns: number }
      round_safe_title: { Args: { p_round_id: string }; Returns: string }
      round_steps_before: {
        Args: { p_round_id: string }
        Returns: {
          answered_count: number
          asked_count: number
          depth: number
          form: Database["public"]["Enums"]["round_form"]
          id: string
          question: string
        }[]
      }
      run_mood_checks: { Args: Record<PropertyKey, never>; Returns: number }
      run_status_checks: { Args: Record<PropertyKey, never>; Returns: number }
      save_answers: {
        Args: {
          p_answers: Json
          p_round_id: string
          p_source?: Database["public"]["Enums"]["response_source"]
        }
        Returns: string
      }
      save_feedback_bundle: {
        Args: {
          p_groups: Json
          p_model: string
          p_prompt_version: string
          p_provider: string
          p_team_id: string
          p_thread_count: number
        }
        Returns: undefined
      }
      search_knowledge: {
        Args: {
          p_embedding?: string
          p_limit?: number
          p_min_similarity?: number
          p_organization_id: string
          p_query: string
          p_team_id?: string
        }
        Returns: {
          cluster_kind: string
          content: string
          created_at: string
          feedback_thread_id: string
          id: string
          kind: Database["public"]["Enums"]["knowledge_kind"]
          matched_text: boolean
          question: string
          question_id: string
          round_id: string
          score: number
          similarity: number
          snippet: string
          team_id: string
          title: string
        }[]
      }
      set_chat_channel_active: {
        Args: { p_active: boolean; p_channel_id: string }
        Returns: undefined
      }
      set_feedback_status: {
        Args: {
          p_status: Database["public"]["Enums"]["feedback_status"]
          p_thread_id: string
        }
        Returns: undefined
      }
      set_mood_check: {
        Args: {
          p_active: boolean
          p_cadence: Database["public"]["Enums"]["mood_cadence"]
          p_duration_days: number
          p_question: string
          p_team_id: string
        }
        Returns: {
          active: boolean
          cadence: Database["public"]["Enums"]["mood_cadence"]
          created_by: string | null
          duration_days: number
          next_run_at: string | null
          paused_reason: string | null
          question: string
          team_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "mood_checks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_organization_role: {
        Args: {
          p_org_id: string
          p_role: Database["public"]["Enums"]["org_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      set_round_analysis_mode: {
        Args: { p_mode: string; p_round_id: string }
        Returns: undefined
      }
      set_status_check: {
        Args: {
          p_active: boolean
          p_duration_hours: number
          p_questions: string[]
          p_start_now?: boolean
          p_start_time: string
          p_team_id: string
          p_weekday: number
        }
        Returns: {
          active: boolean
          created_by: string | null
          duration_hours: number
          next_run_at: string | null
          paused_reason: string | null
          questions: string[]
          start_time: string
          team_id: string
          updated_at: string
          weekday: number
        }
        SetofOptions: {
          from: "*"
          to: "status_checks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_web_form: {
        Args: {
          p_active: boolean
          p_categories: string[]
          p_default_team_id: string
          p_intro: string
          p_new_token?: boolean
          p_organization_id: string
        }
        Returns: {
          active: boolean
          categories: string[]
          created_by: string | null
          default_team_id: string | null
          intro: string | null
          organization_id: string
          token: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "web_forms"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      shares_org_with: { Args: { p_user_id: string }; Returns: boolean }
      shares_team_with: { Args: { p_user_id: string }; Returns: boolean }
      start_mood_round: { Args: { p_team_id: string }; Returns: string }
      start_status_round: { Args: { p_team_id: string }; Returns: string }
      status_next_run: {
        Args: { p_after: string; p_time: string; p_weekday: number }
        Returns: string
      }
      submit_web_request: {
        Args: {
          p_category: string
          p_client_hash: string
          p_company: string
          p_email: string
          p_message: string
          p_name: string
          p_phone: string
          p_token: string
        }
        Returns: string
      }
      sync_analysis_knowledge: {
        Args: { p_round_id: string }
        Returns: undefined
      }
      sync_feedback_knowledge: {
        Args: { p_thread_id: string }
        Returns: undefined
      }
      transfer_organization: {
        Args: { p_org_id: string; p_user_id: string }
        Returns: undefined
      }
      transfer_team: {
        Args: { p_team_id: string; p_user_id: string }
        Returns: undefined
      }
      vote_is_accepted: {
        Args: {
          p_abstain: number
          p_asked: number
          p_majority: Database["public"]["Enums"]["majority_rule"]
          p_no: number
          p_quorum_percent: number
          p_yes: number
        }
        Returns: boolean
      }
      web_form_public: {
        Args: { p_token: string }
        Returns: {
          categories: string[]
          intro: string
          organization_name: string
        }[]
      }
    }
    Enums: {
      answer_type: "text" | "yes_no" | "single" | "multiple" | "scale" | "vote"
      chat_finding_kind: "decision" | "task" | "question" | "problem"
      chat_finding_status: "proposed" | "confirmed" | "dismissed"
      feedback_kind: "question" | "hint"
      feedback_status: "open" | "answered"
      job_kind: "transcribe" | "analyze"
      job_status: "pending" | "running" | "done" | "failed"
      knowledge_kind: "overview" | "cluster" | "decision" | "feedback"
      majority_rule: "simple" | "two_thirds" | "unanimous"
      mood_cadence: "weekly" | "biweekly" | "monthly"
      org_role: "owner" | "member" | "guest"
      response_source: "text" | "voice"
      round_form: "question" | "exchange" | "poll" | "vote"
      round_status: "open" | "closed" | "decided"
      team_role: "lead" | "member"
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
      answer_type: ["text", "yes_no", "single", "multiple", "scale", "vote"],
      chat_finding_kind: ["decision", "task", "question", "problem"],
      chat_finding_status: ["proposed", "confirmed", "dismissed"],
      feedback_kind: ["question", "hint"],
      feedback_status: ["open", "answered"],
      job_kind: ["transcribe", "analyze"],
      job_status: ["pending", "running", "done", "failed"],
      knowledge_kind: ["overview", "cluster", "decision", "feedback"],
      majority_rule: ["simple", "two_thirds", "unanimous"],
      mood_cadence: ["weekly", "biweekly", "monthly"],
      org_role: ["owner", "member", "guest"],
      response_source: ["text", "voice"],
      round_form: ["question", "exchange", "poll", "vote"],
      round_status: ["open", "closed", "decided"],
      team_role: ["lead", "member"],
    },
  },
} as const
