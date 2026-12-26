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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      activity: {
        Row: {
          action: string
          actor_id: string | null
          at: string
          board_id: string
          card_id: string | null
          data: NonNullable<Json>
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          at?: string
          board_id: string
          card_id?: string | null
          data?: NonNullable<Json>
          id?: never
        }
        Update: {
          action?: string
          actor_id?: string | null
          at?: string
          board_id?: string
          card_id?: string | null
          data?: NonNullable<Json>
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "activity_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit: {
        Row: {
          action: string
          actor_id: string | null
          actor_label: string
          at: string
          details: NonNullable<Json>
          id: number
          target_label: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_label?: string
          at?: string
          details?: NonNullable<Json>
          id?: never
          target_label?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_label?: string
          at?: string
          details?: NonNullable<Json>
          id?: never
          target_label?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_suggestions: {
        Row: {
          card_id: string
          created_at: string
          created_by: string | null
          description: string
          hashtags: string[]
          id: string
          input_tokens: number | null
          model: string
          output_tokens: number | null
          titles: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          created_by?: string | null
          description?: string
          hashtags?: string[]
          id?: string
          input_tokens?: number | null
          model: string
          output_tokens?: number | null
          titles?: NonNullable<Json>
        }
        Update: {
          card_id?: string
          created_at?: string
          created_by?: string | null
          description?: string
          hashtags?: string[]
          id?: string
          input_tokens?: number | null
          model?: string
          output_tokens?: number | null
          titles?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "ai_suggestions_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_suggestions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_idempotency: {
        Row: {
          body: NonNullable<Json>
          created_at: string
          idem_key: string
          key_id: string
          status: number
        }
        ComputedFields: never
        Insert: {
          body: NonNullable<Json>
          created_at?: string
          idem_key: string
          key_id: string
          status: number
        }
        Update: {
          body?: NonNullable<Json>
          created_at?: string
          idem_key?: string
          key_id?: string
          status?: number
        }
        Relationships: [
          {
            foreignKeyName: "api_idempotency_key_id_fkey"
            columns: ["key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      api_keys: {
        Row: {
          board_ids: string[] | null
          created_at: string
          id: string
          key_hash: string
          last_used_at: string | null
          name: string
          owner_id: string
          prefix: string
          revoked_at: string | null
          scope: string
        }
        ComputedFields: never
        Insert: {
          board_ids?: string[] | null
          created_at?: string
          id?: string
          key_hash: string
          last_used_at?: string | null
          name: string
          owner_id: string
          prefix: string
          revoked_at?: string | null
          scope?: string
        }
        Update: {
          board_ids?: string[] | null
          created_at?: string
          id?: string
          key_hash?: string
          last_used_at?: string | null
          name?: string
          owner_id?: string
          prefix?: string
          revoked_at?: string | null
          scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_rate: {
        Row: {
          hits: number
          key_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          hits?: number
          key_id: string
          window_start: string
        }
        Update: {
          hits?: number
          key_id?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_rate_key_id_fkey"
            columns: ["key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          bytes: number
          card_id: string
          delete_reason: Database["public"]["Enums"]["delete_reason"] | null
          deleted_at: string | null
          duration_s: number | null
          file_name: string
          height: number | null
          id: string
          is_current: boolean
          mime: string
          slot: Database["public"]["Enums"]["attach_slot"]
          storage_key: string
          uploaded_at: string
          uploaded_by: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          bytes: number
          card_id: string
          delete_reason?: Database["public"]["Enums"]["delete_reason"] | null
          deleted_at?: string | null
          duration_s?: number | null
          file_name?: string
          height?: number | null
          id?: string
          is_current?: boolean
          mime: string
          slot: Database["public"]["Enums"]["attach_slot"]
          storage_key: string
          uploaded_at?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Update: {
          bytes?: number
          card_id?: string
          delete_reason?: Database["public"]["Enums"]["delete_reason"] | null
          deleted_at?: string | null
          duration_s?: number | null
          file_name?: string
          height?: number | null
          id?: string
          is_current?: boolean
          mime?: string
          slot?: Database["public"]["Enums"]["attach_slot"]
          storage_key?: string
          uploaded_at?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "attachments_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_rules: {
        Row: {
          actions: NonNullable<Json>
          board_id: string
          created_at: string
          created_by: string | null
          enabled: boolean
          id: string
          last_error: string | null
          last_run_at: string | null
          run_count: number
          trigger: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actions: NonNullable<Json>
          board_id: string
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_run_at?: string | null
          run_count?: number
          trigger: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          actions?: NonNullable<Json>
          board_id?: string
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_run_at?: string | null
          run_count?: number
          trigger?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_rules_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_runs: {
        Row: {
          key: string
          ran_at: string
          rule_id: string
        }
        ComputedFields: never
        Insert: {
          key: string
          ran_at?: string
          rule_id: string
        }
        Update: {
          key?: string
          ran_at?: string
          rule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_runs_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "automation_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      board_invites: {
        Row: {
          board_id: string
          created_at: string
          email: string
          invited_by: string | null
          role: Database["public"]["Enums"]["member_role"]
        }
        ComputedFields: never
        Insert: {
          board_id: string
          created_at?: string
          email: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["member_role"]
        }
        Update: {
          board_id?: string
          created_at?: string
          email?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["member_role"]
        }
        Relationships: [
          {
            foreignKeyName: "board_invites_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      board_labels: {
        Row: {
          board_id: string
          color: string
          created_at: string
          id: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          board_id: string
          color: string
          created_at?: string
          id?: string
          name?: string
          position?: number
        }
        Update: {
          board_id?: string
          color?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "board_labels_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
        ]
      }
      board_links: {
        Row: {
          board_id: string
          created_at: string
          created_by: string | null
          role: Database["public"]["Enums"]["member_role"]
          token: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          created_at?: string
          created_by?: string | null
          role?: Database["public"]["Enums"]["member_role"]
          token: string
        }
        Update: {
          board_id?: string
          created_at?: string
          created_by?: string | null
          role?: Database["public"]["Enums"]["member_role"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_links_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: true
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      board_members: {
        Row: {
          added_at: string
          board_id: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          board_id: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        Update: {
          added_at?: string
          board_id?: string
          role?: Database["public"]["Enums"]["member_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_members_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      board_powerups: {
        Row: {
          board_id: string
          enabled: boolean
          kind: string
          secret: string | null
          settings: NonNullable<Json>
          updated_at: string
          updated_by: string | null
          webhook_id: string | null
        }
        ComputedFields: never
        Insert: {
          board_id: string
          enabled?: boolean
          kind: string
          secret?: string | null
          settings?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          webhook_id?: string | null
        }
        Update: {
          board_id?: string
          enabled?: boolean
          kind?: string
          secret?: string | null
          settings?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          webhook_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "board_powerups_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_powerups_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_powerups_webhook_id_fkey"
            columns: ["webhook_id"]
            isOneToOne: false
            referencedRelation: "webhooks"
            referencedColumns: ["id"]
          },
        ]
      }
      board_stars: {
        Row: {
          board_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          board_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_stars_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_stars_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      board_visits: {
        Row: {
          board_id: string
          user_id: string
          visited_at: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          user_id: string
          visited_at?: string
        }
        Update: {
          board_id?: string
          user_id?: string
          visited_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_visits_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_visits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      boards: {
        Row: {
          archived_at: string | null
          background: string | null
          card_retention_days: number
          client_name: string
          code: string
          created_at: string
          created_by: string | null
          description: string
          id: string
          is_template: boolean
          name: string
          next_card_number: number
          updated_at: string
          visibility: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          background?: string | null
          card_retention_days?: number
          client_name?: string
          code: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          is_template?: boolean
          name: string
          next_card_number?: number
          updated_at?: string
          visibility?: string
          workspace_id: string
        }
        Update: {
          archived_at?: string | null
          background?: string | null
          card_retention_days?: number
          client_name?: string
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          is_template?: boolean
          name?: string
          next_card_number?: number
          updated_at?: string
          visibility?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "boards_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "boards_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      card_field_values: {
        Row: {
          card_id: string
          field_id: string
          member_id: string | null
          option_id: string | null
          updated_at: string
          updated_by: string | null
          value_bool: boolean | null
          value_date: string | null
          value_number: number | null
          value_text: string | null
        }
        ComputedFields: never
        Insert: {
          card_id: string
          field_id: string
          member_id?: string | null
          option_id?: string | null
          updated_at?: string
          updated_by?: string | null
          value_bool?: boolean | null
          value_date?: string | null
          value_number?: number | null
          value_text?: string | null
        }
        Update: {
          card_id?: string
          field_id?: string
          member_id?: string | null
          option_id?: string | null
          updated_at?: string
          updated_by?: string | null
          value_bool?: boolean | null
          value_date?: string | null
          value_number?: number | null
          value_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "card_field_values_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_field_values_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "custom_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_field_values_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_field_values_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "custom_field_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_field_values_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      card_labels: {
        Row: {
          card_id: string
          label_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          label_id: string
        }
        Update: {
          card_id?: string
          label_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_labels_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_labels_label_id_fkey"
            columns: ["label_id"]
            isOneToOne: false
            referencedRelation: "board_labels"
            referencedColumns: ["id"]
          },
        ]
      }
      card_links: {
        Row: {
          card_id: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          position: number
          title: string
          url: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          position?: number
          title?: string
          url: string
        }
        Update: {
          card_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          position?: number
          title?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_links_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      card_members: {
        Row: {
          added_at: string
          card_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          card_id: string
          user_id: string
        }
        Update: {
          added_at?: string
          card_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_members_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      card_repeats: {
        Row: {
          at_hour: number
          board_id: string
          card_id: string
          created_at: string
          created_by: string | null
          due_days: number | null
          every: string
          last_at: string | null
          month_day: number | null
          next_at: string
          tz: string
          weekdays: number[]
        }
        ComputedFields: never
        Insert: {
          at_hour?: number
          board_id: string
          card_id: string
          created_at?: string
          created_by?: string | null
          due_days?: number | null
          every: string
          last_at?: string | null
          month_day?: number | null
          next_at: string
          tz?: string
          weekdays?: number[]
        }
        Update: {
          at_hour?: number
          board_id?: string
          card_id?: string
          created_at?: string
          created_by?: string | null
          due_days?: number | null
          every?: string
          last_at?: string | null
          month_day?: number | null
          next_at?: string
          tz?: string
          weekdays?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "card_repeats_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_repeats_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: true
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_repeats_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cards: {
        Row: {
          archived_at: string | null
          board_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          done_at: string | null
          due_at: string | null
          due_reminder: number | null
          due_repeat: string
          expires_at: string | null
          expiry_reason: string | null
          final_render_url: string | null
          id: string
          is_template: boolean
          keep_count: number
          list_id: string
          number: number
          position: number
          published_url: string | null
          render_extra: string[]
          script: string | null
          start_at: string | null
          thumbnail_chosen: Database["public"]["Enums"]["option_abc"] | null
          title_a: string | null
          title_b: string | null
          title_c: string | null
          title_chosen: Database["public"]["Enums"]["option_abc"] | null
          trello_card_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          board_id: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          done_at?: string | null
          due_at?: string | null
          due_reminder?: number | null
          due_repeat?: string
          expires_at?: string | null
          expiry_reason?: string | null
          final_render_url?: string | null
          id?: string
          is_template?: boolean
          keep_count?: number
          list_id: string
          number: number
          position: number
          published_url?: string | null
          render_extra?: string[]
          script?: string | null
          start_at?: string | null
          thumbnail_chosen?: Database["public"]["Enums"]["option_abc"] | null
          title_a?: string | null
          title_b?: string | null
          title_c?: string | null
          title_chosen?: Database["public"]["Enums"]["option_abc"] | null
          trello_card_id?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          board_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          done_at?: string | null
          due_at?: string | null
          due_reminder?: number | null
          due_repeat?: string
          expires_at?: string | null
          expiry_reason?: string | null
          final_render_url?: string | null
          id?: string
          is_template?: boolean
          keep_count?: number
          list_id?: string
          number?: number
          position?: number
          published_url?: string | null
          render_extra?: string[]
          script?: string | null
          start_at?: string | null
          thumbnail_chosen?: Database["public"]["Enums"]["option_abc"] | null
          title_a?: string | null
          title_b?: string | null
          title_c?: string | null
          title_chosen?: Database["public"]["Enums"]["option_abc"] | null
          trello_card_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cards_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cards_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cards_list_id_board_id_fkey"
            columns: ["list_id", "board_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id", "board_id"]
          },
        ]
      }
      checklist_items: {
        Row: {
          assignee_id: string | null
          checklist_id: string
          created_at: string
          done: boolean
          due_at: string | null
          id: string
          position: number
          text: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          checklist_id: string
          created_at?: string
          done?: boolean
          due_at?: string | null
          id?: string
          position?: number
          text: string
        }
        Update: {
          assignee_id?: string | null
          checklist_id?: string
          created_at?: string
          done?: boolean
          due_at?: string | null
          id?: string
          position?: number
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_items_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "checklists"
            referencedColumns: ["id"]
          },
        ]
      }
      checklists: {
        Row: {
          card_id: string
          created_at: string
          hide_checked: boolean
          id: string
          position: number
          title: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          hide_checked?: boolean
          id?: string
          position?: number
          title?: string
        }
        Update: {
          card_id?: string
          created_at?: string
          hide_checked?: boolean
          id?: string
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklists_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          author_id: string | null
          body: string
          card_id: string
          created_at: string
          edited_at: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          card_id: string
          created_at?: string
          edited_at?: string | null
          id?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          card_id?: string
          created_at?: string
          edited_at?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_field_options: {
        Row: {
          color: string
          field_id: string
          id: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          color?: string
          field_id: string
          id?: string
          name: string
          position?: number
        }
        Update: {
          color?: string
          field_id?: string
          id?: string
          name?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "custom_field_options_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "custom_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_fields: {
        Row: {
          board_id: string
          created_at: string
          id: string
          name: string
          position: number
          required: boolean
          show_on_front: boolean
          type: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          created_at?: string
          id?: string
          name: string
          position?: number
          required?: boolean
          show_on_front?: boolean
          type: string
        }
        Update: {
          board_id?: string
          created_at?: string
          id?: string
          name?: string
          position?: number
          required?: boolean
          show_on_front?: boolean
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_fields_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
        ]
      }
      dubs: {
        Row: {
          board_id: string
          busy_until: string | null
          bytes: number | null
          card_id: string | null
          created_at: string
          created_by: string | null
          duration_s: number | null
          el_id: string | null
          error: string | null
          expires_at: string | null
          id: string
          ready_at: string | null
          source_url: string
          status: string
          storage_key: string | null
          target_lang: string
          title: string
          watermark: boolean
        }
        ComputedFields: never
        Insert: {
          board_id: string
          busy_until?: string | null
          bytes?: number | null
          card_id?: string | null
          created_at?: string
          created_by?: string | null
          duration_s?: number | null
          el_id?: string | null
          error?: string | null
          expires_at?: string | null
          id?: string
          ready_at?: string | null
          source_url: string
          status?: string
          storage_key?: string | null
          target_lang: string
          title: string
          watermark?: boolean
        }
        Update: {
          board_id?: string
          busy_until?: string | null
          bytes?: number | null
          card_id?: string | null
          created_at?: string
          created_by?: string | null
          duration_s?: number | null
          el_id?: string | null
          error?: string | null
          expires_at?: string | null
          id?: string
          ready_at?: string | null
          source_url?: string
          status?: string
          storage_key?: string | null
          target_lang?: string
          title?: string
          watermark?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "dubs_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dubs_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dubs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inbox_items: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          title: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inbox_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integrations: {
        Row: {
          hint: string | null
          options: NonNullable<Json>
          provider: string
          secret_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          hint?: string | null
          options?: NonNullable<Json>
          provider: string
          secret_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          hint?: string | null
          options?: NonNullable<Json>
          provider?: string
          secret_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "integrations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lists: {
        Row: {
          archived_at: string | null
          board_id: string
          color: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["list_kind"]
          name: string
          pinned: boolean
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          board_id: string
          color?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["list_kind"]
          name: string
          pinned?: boolean
          position: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          board_id?: string
          color?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["list_kind"]
          name?: string
          pinned?: boolean
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lists_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
        ]
      }
      login_allowlist: {
        Row: {
          added_at: string
          claimed_at: string | null
          email: string
          failed_attempts: number
          invite_code_hash: string | null
          invite_expires_at: string | null
          invited_name: string | null
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          claimed_at?: string | null
          email: string
          failed_attempts?: number
          invite_code_hash?: string | null
          invite_expires_at?: string | null
          invited_name?: string | null
        }
        Update: {
          added_at?: string
          claimed_at?: string | null
          email?: string
          failed_attempts?: number
          invite_code_hash?: string | null
          invite_expires_at?: string | null
          invited_name?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string | null
          board_id: string | null
          card_id: string | null
          created_at: string
          data: NonNullable<Json>
          dedupe: string | null
          id: number
          kind: string
          read_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          board_id?: string | null
          card_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          dedupe?: string | null
          id?: never
          kind: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          board_id?: string | null
          card_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          dedupe?: string | null
          id?: never
          kind?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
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
      profile_contacts: {
        Row: {
          phone: string
          shared: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          phone?: string
          shared?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          phone?: string
          shared?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_contacts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_details: {
        Row: {
          about: string
          color: string
          hours: string
          job: string
          skills: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          about?: string
          color?: string
          hours?: string
          job?: string
          skills?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          about?: string
          color?: string
          hours?: string
          job?: string
          skills?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_details_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          ai_access: boolean
          created_at: string
          digest_email: boolean
          digest_sent_on: string | null
          dub_access: boolean
          email: string
          id: string
          is_owner: boolean
          label_patterns: boolean
          name: string
          suspended_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_access?: boolean
          created_at?: string
          digest_email?: boolean
          digest_sent_on?: string | null
          dub_access?: boolean
          email?: string
          id: string
          is_owner?: boolean
          label_patterns?: boolean
          name?: string
          suspended_at?: string | null
          updated_at?: string
        }
        Update: {
          ai_access?: boolean
          created_at?: string
          digest_email?: boolean
          digest_sent_on?: string | null
          dub_access?: boolean
          email?: string
          id?: string
          is_owner?: boolean
          label_patterns?: boolean
          name?: string
          suspended_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      script_versions: {
        Row: {
          body: string
          card_id: string
          created_at: string
          created_by: string | null
          file_name: string
          id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          body: string
          card_id: string
          created_at?: string
          created_by?: string | null
          file_name?: string
          id?: string
          source: string
        }
        Update: {
          body?: string
          card_id?: string
          created_at?: string
          created_by?: string | null
          file_name?: string
          id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "script_versions_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "script_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_deletions: {
        Row: {
          key: string
          queued_at: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          key: string
          queued_at?: string
          reason: string
        }
        Update: {
          key?: string
          queued_at?: string
          reason?: string
        }
        Relationships: []
      }
      webhook_deliveries: {
        Row: {
          attempts: number
          board_id: string | null
          card_id: string | null
          created_at: string
          event: string
          finished_at: string | null
          id: string
          last_error: string | null
          next_try_at: string
          payload: NonNullable<Json>
          request_id: number | null
          response_code: number | null
          sent_at: string | null
          status: string
          webhook_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          board_id?: string | null
          card_id?: string | null
          created_at?: string
          event: string
          finished_at?: string | null
          id?: string
          last_error?: string | null
          next_try_at?: string
          payload: NonNullable<Json>
          request_id?: number | null
          response_code?: number | null
          sent_at?: string | null
          status?: string
          webhook_id: string
        }
        Update: {
          attempts?: number
          board_id?: string | null
          card_id?: string | null
          created_at?: string
          event?: string
          finished_at?: string | null
          id?: string
          last_error?: string | null
          next_try_at?: string
          payload?: NonNullable<Json>
          request_id?: number | null
          response_code?: number | null
          sent_at?: string | null
          status?: string
          webhook_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_webhook_id_fkey"
            columns: ["webhook_id"]
            isOneToOne: false
            referencedRelation: "webhooks"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_marks: {
        Row: {
          card_id: string
          event: string
          mark: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          event: string
          mark: string
        }
        Update: {
          card_id?: string
          event?: string
          mark?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_marks_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      webhooks: {
        Row: {
          active: boolean
          board_ids: string[] | null
          created_at: string
          created_by: string | null
          events: string[]
          format: string
          id: string
          last_at: string | null
          last_status: string | null
          link_base: string | null
          name: string
          powerup_board: string | null
          secret: string
          url: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          board_ids?: string[] | null
          created_at?: string
          created_by?: string | null
          events: string[]
          format?: string
          id?: string
          last_at?: string | null
          last_status?: string | null
          link_base?: string | null
          name: string
          powerup_board?: string | null
          secret: string
          url: string
        }
        Update: {
          active?: boolean
          board_ids?: string[] | null
          created_at?: string
          created_by?: string | null
          events?: string[]
          format?: string
          id?: string
          last_at?: string | null
          last_status?: string | null
          link_base?: string | null
          name?: string
          powerup_board?: string | null
          secret?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhooks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webhooks_powerup_board_fkey"
            columns: ["powerup_board"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          added_at: string
          role: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          role?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          added_at?: string
          role?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspaces_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      youtube_stats: {
        Row: {
          card_id: string
          comments: number | null
          fetched_at: string
          likes: number | null
          video_id: string
          views: number | null
        }
        ComputedFields: never
        Insert: {
          card_id: string
          comments?: number | null
          fetched_at?: string
          likes?: number | null
          video_id: string
          views?: number | null
        }
        Update: {
          card_id?: string
          comments?: number | null
          fetched_at?: string
          likes?: number | null
          video_id?: string
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "youtube_stats_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: true
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      api_board: {
        Args: { p_actor: string; p_args?: Json; p_board: string; p_op: string }
        Returns: Json
      }
      api_card: {
        Args: { p_actor: string; p_args?: Json; p_card: string; p_op: string }
        Returns: Json
      }
      api_card_extra: {
        Args: { p_actor: string; p_args?: Json; p_card: string; p_op: string }
        Returns: Json
      }
      api_do: {
        Args: { p_actor: string; p_args?: Json; p_card: string; p_op: string }
        Returns: Json
      }
      api_hit: { Args: { p_key: string; p_limit?: number }; Returns: boolean }
      board_link_info: {
        Args: { p_token: string }
        Returns: {
          already_member: boolean
          board_code: string
          board_name: string
          role: Database["public"]["Enums"]["member_role"]
        }[]
      }
      card_missing: { Args: { p_card: string }; Returns: string[] }
      clear_card_repeat: { Args: { p_card: string }; Returns: undefined }
      copy_card: {
        Args: { p_card: string; p_list: string; p_title: string }
        Returns: {
          archived_at: string | null
          board_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          done_at: string | null
          due_at: string | null
          due_reminder: number | null
          due_repeat: string
          expires_at: string | null
          expiry_reason: string | null
          final_render_url: string | null
          id: string
          is_template: boolean
          keep_count: number
          list_id: string
          number: number
          position: number
          published_url: string | null
          render_extra: string[]
          script: string | null
          start_at: string | null
          thumbnail_chosen: Database["public"]["Enums"]["option_abc"] | null
          title_a: string | null
          title_b: string | null
          title_c: string | null
          title_chosen: Database["public"]["Enums"]["option_abc"] | null
          trello_card_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "cards"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_card: {
        Args: { p_list: string; p_title: string }
        Returns: {
          archived_at: string | null
          board_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          done_at: string | null
          due_at: string | null
          due_reminder: number | null
          due_repeat: string
          expires_at: string | null
          expiry_reason: string | null
          final_render_url: string | null
          id: string
          is_template: boolean
          keep_count: number
          list_id: string
          number: number
          position: number
          published_url: string | null
          render_extra: string[]
          script: string | null
          start_at: string | null
          thumbnail_chosen: Database["public"]["Enums"]["option_abc"] | null
          title_a: string | null
          title_b: string | null
          title_c: string | null
          title_chosen: Database["public"]["Enums"]["option_abc"] | null
          trello_card_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "cards"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_own_board: {
        Args: {
          p_background: string
          p_client: string
          p_code: string
          p_name: string
          p_workspace: string
        }
        Returns: string
      }
      create_workspace: { Args: { p_name: string }; Returns: string }
      delete_board: {
        Args: { p_board: string; p_code: string }
        Returns: undefined
      }
      delete_workspace: {
        Args: { p_name: string; p_ws: string }
        Returns: number
      }
      dub_worker_ok: { Args: { p_secret: string }; Returns: boolean }
      dub_worker_register: { Args: { p_url: string }; Returns: undefined }
      integration_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          has_key: boolean
          hint: string
          options: Json
          provider: string
          updated_at: string
          updated_by: string
        }[]
      }
      integration_remove: { Args: { p_provider: string }; Returns: undefined }
      integration_save: {
        Args: { p_key: string; p_options: Json; p_provider: string }
        Returns: undefined
      }
      integration_secrets: {
        Args: Record<PropertyKey, never>
        Returns: {
          options: Json
          provider: string
          secret: string
        }[]
      }
      join_board_by_link: { Args: { p_token: string }; Returns: string }
      keep_card: { Args: { p_card: string }; Returns: string }
      move_card: {
        Args: { p_card: string; p_list: string; p_position: number }
        Returns: undefined
      }
      move_card_to_board: {
        Args: { p_card: string; p_list: string; p_position: number }
        Returns: number
      }
      powerup_calendar_reset: { Args: { p_board: string }; Returns: undefined }
      powerup_details: { Args: { p_board: string }; Returns: Json }
      powerup_discord_add: {
        Args: {
          p_base: string
          p_board: string
          p_events: string[]
          p_name: string
          p_url: string
        }
        Returns: string
      }
      powerup_discord_remove_hook: {
        Args: { p_hook: string }
        Returns: undefined
      }
      powerup_discord_test_hook: {
        Args: { p_hook: string }
        Returns: undefined
      }
      powerup_discord_update: {
        Args: {
          p_base: string
          p_events: string[]
          p_hook: string
          p_name: string
          p_url: string
        }
        Returns: undefined
      }
      press_board_button: { Args: { p_rule: string }; Returns: Json }
      press_card_button: {
        Args: { p_card: string; p_rule: string }
        Returns: Json
      }
      rebalance_list: { Args: { p_list: string }; Returns: undefined }
      rebalance_lists: { Args: { p_board: string }; Returns: undefined }
      rename_workspace: {
        Args: { p_name: string; p_ws: string }
        Returns: undefined
      }
      run_rule_now: { Args: { p_rule: string }; Returns: number }
      set_board_visibility: {
        Args: { p_board: string; p_visibility: string }
        Returns: undefined
      }
      set_card_repeat: {
        Args: {
          p_card: string
          p_due_days: number
          p_every: string
          p_hour: number
          p_month_day: number
          p_tz?: string
          p_weekdays: number[]
        }
        Returns: string
      }
      set_powerup: {
        Args: {
          p_board: string
          p_enabled: boolean
          p_kind: string
          p_settings?: Json
        }
        Returns: undefined
      }
      webhook_retry: { Args: { p_delivery: string }; Returns: undefined }
      webhook_test: { Args: { p_hook: string }; Returns: number }
    }
    Enums: {
      attach_slot:
        | "thumb_a"
        | "thumb_b"
        | "thumb_c"
        | "audio"
        | "copyright"
        | "to_sort"
        | "file"
      delete_reason: "replaced" | "expired" | "manual"
      list_kind: "normal" | "ready" | "done"
      member_role: "manager" | "editor" | "client"
      option_abc: "a" | "b" | "c"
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
      attach_slot: [
        "thumb_a",
        "thumb_b",
        "thumb_c",
        "audio",
        "copyright",
        "to_sort",
        "file",
      ],
      delete_reason: ["replaced", "expired", "manual"],
      list_kind: ["normal", "ready", "done"],
      member_role: ["manager", "editor", "client"],
      option_abc: ["a", "b", "c"],
    },
  },
} as const
