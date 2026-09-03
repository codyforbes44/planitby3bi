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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor: string | null
          created_at: string
          details: Json
          id: string
          target_user: string | null
        }
        Insert: {
          action: string
          actor?: string | null
          created_at?: string
          details?: Json
          id?: string
          target_user?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          created_at?: string
          details?: Json
          id?: string
          target_user?: string | null
        }
        Relationships: []
      }
      agent_assignments: {
        Row: {
          active: boolean
          agent_id: string
          assigned_by: string | null
          created_at: string
          label: string | null
          notes: string | null
          persona_email: string | null
          persona_name: string | null
          phone_number: string | null
          phone_number_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          active?: boolean
          agent_id: string
          assigned_by?: string | null
          created_at?: string
          label?: string | null
          notes?: string | null
          persona_email?: string | null
          persona_name?: string | null
          phone_number?: string | null
          phone_number_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          agent_id?: string
          assigned_by?: string | null
          created_at?: string
          label?: string | null
          notes?: string | null
          persona_email?: string | null
          persona_name?: string | null
          phone_number?: string | null
          phone_number_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agent_contacts: {
        Row: {
          agent_id: string | null
          created_at: string
          email: string | null
          first_message: string | null
          id: string
          name: string
          phone: string | null
          prompt_extra: string | null
          prompt_override: string | null
          role: string | null
          sort_order: number
          updated_at: string
          user_id: string
          voice_id: string | null
        }
        Insert: {
          agent_id?: string | null
          created_at?: string
          email?: string | null
          first_message?: string | null
          id?: string
          name: string
          phone?: string | null
          prompt_extra?: string | null
          prompt_override?: string | null
          role?: string | null
          sort_order?: number
          updated_at?: string
          user_id: string
          voice_id?: string | null
        }
        Update: {
          agent_id?: string | null
          created_at?: string
          email?: string | null
          first_message?: string | null
          id?: string
          name?: string
          phone?: string | null
          prompt_extra?: string | null
          prompt_override?: string | null
          role?: string | null
          sort_order?: number
          updated_at?: string
          user_id?: string
          voice_id?: string | null
        }
        Relationships: []
      }
      agent_knowledge: {
        Row: {
          content: string
          created_at: string
          enabled: boolean
          id: string
          sort_order: number
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          content?: string
          created_at?: string
          enabled?: boolean
          id?: string
          sort_order?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          enabled?: boolean
          id?: string
          sort_order?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agent_parity_reports: {
        Row: {
          agents: Json
          alert_error: string | null
          alerted_at: string | null
          baseline_agent_id: string
          baseline_kb_count: number
          baseline_label: string | null
          baseline_tool_count: number
          created_at: string
          drifted: boolean
          id: string
        }
        Insert: {
          agents?: Json
          alert_error?: string | null
          alerted_at?: string | null
          baseline_agent_id: string
          baseline_kb_count?: number
          baseline_label?: string | null
          baseline_tool_count?: number
          created_at?: string
          drifted?: boolean
          id?: string
        }
        Update: {
          agents?: Json
          alert_error?: string | null
          alerted_at?: string | null
          baseline_agent_id?: string
          baseline_kb_count?: number
          baseline_label?: string | null
          baseline_tool_count?: number
          created_at?: string
          drifted?: boolean
          id?: string
        }
        Relationships: []
      }
      agent_settings: {
        Row: {
          created_at: string
          disabled_tools: string[]
          first_message: string | null
          persona_name: string | null
          personality: string | null
          prompt_extra: string | null
          prompt_override: string | null
          tone: string | null
          updated_at: string
          user_id: string
          variables: Json
          verbosity: string | null
        }
        Insert: {
          created_at?: string
          disabled_tools?: string[]
          first_message?: string | null
          persona_name?: string | null
          personality?: string | null
          prompt_extra?: string | null
          prompt_override?: string | null
          tone?: string | null
          updated_at?: string
          user_id: string
          variables?: Json
          verbosity?: string | null
        }
        Update: {
          created_at?: string
          disabled_tools?: string[]
          first_message?: string | null
          persona_name?: string | null
          personality?: string | null
          prompt_extra?: string | null
          prompt_override?: string | null
          tone?: string | null
          updated_at?: string
          user_id?: string
          variables?: Json
          verbosity?: string | null
        }
        Relationships: []
      }
      appointments: {
        Row: {
          all_day: boolean
          byweekday: string[]
          created_at: string
          deleted_at: string | null
          done: boolean
          ends_at: string | null
          google_calendar_id: string | null
          google_event_id: string | null
          id: string
          is_private: boolean
          location: string | null
          notes: string | null
          recur_interval: number
          recurrence: string
          starts_at: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          all_day?: boolean
          byweekday?: string[]
          created_at?: string
          deleted_at?: string | null
          done?: boolean
          ends_at?: string | null
          google_calendar_id?: string | null
          google_event_id?: string | null
          id?: string
          is_private?: boolean
          location?: string | null
          notes?: string | null
          recur_interval?: number
          recurrence?: string
          starts_at: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          all_day?: boolean
          byweekday?: string[]
          created_at?: string
          deleted_at?: string | null
          done?: boolean
          ends_at?: string | null
          google_calendar_id?: string | null
          google_event_id?: string | null
          id?: string
          is_private?: boolean
          location?: string | null
          notes?: string | null
          recur_interval?: number
          recurrence?: string
          starts_at?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_looks: {
        Row: {
          accent: string
          created_at: string
          id: string
          name: string
          storage_path: string
          tagline: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          accent?: string
          created_at?: string
          id?: string
          name: string
          storage_path: string
          tagline?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          accent?: string
          created_at?: string
          id?: string
          name?: string
          storage_path?: string
          tagline?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      calls: {
        Row: {
          batch_id: string | null
          call_outcome: string | null
          callback_at: string | null
          callback_attempts: number
          contact_id: string | null
          contact_name: string
          conversation_id: string | null
          created_at: string
          disposition: string | null
          follow_up_at: string | null
          id: string
          is_agent_call: boolean
          is_private: boolean
          max_callback_attempts: number
          notes: string | null
          outbound_mode: string | null
          outcome_checked_at: string | null
          phone: string | null
          placed_at: string | null
          purpose: string | null
          resolved: boolean
          scheduled_at: string | null
          status: string
          transcript: string | null
          updated_at: string
          user_id: string
          voicemail_left: boolean
          voicemail_transcript: string | null
        }
        Insert: {
          batch_id?: string | null
          call_outcome?: string | null
          callback_at?: string | null
          callback_attempts?: number
          contact_id?: string | null
          contact_name: string
          conversation_id?: string | null
          created_at?: string
          disposition?: string | null
          follow_up_at?: string | null
          id?: string
          is_agent_call?: boolean
          is_private?: boolean
          max_callback_attempts?: number
          notes?: string | null
          outbound_mode?: string | null
          outcome_checked_at?: string | null
          phone?: string | null
          placed_at?: string | null
          purpose?: string | null
          resolved?: boolean
          scheduled_at?: string | null
          status?: string
          transcript?: string | null
          updated_at?: string
          user_id: string
          voicemail_left?: boolean
          voicemail_transcript?: string | null
        }
        Update: {
          batch_id?: string | null
          call_outcome?: string | null
          callback_at?: string | null
          callback_attempts?: number
          contact_id?: string | null
          contact_name?: string
          conversation_id?: string | null
          created_at?: string
          disposition?: string | null
          follow_up_at?: string | null
          id?: string
          is_agent_call?: boolean
          is_private?: boolean
          max_callback_attempts?: number
          notes?: string | null
          outbound_mode?: string | null
          outcome_checked_at?: string | null
          phone?: string | null
          placed_at?: string | null
          purpose?: string | null
          resolved?: boolean
          scheduled_at?: string | null
          status?: string
          transcript?: string | null
          updated_at?: string
          user_id?: string
          voicemail_left?: boolean
          voicemail_transcript?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calls_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: Json
          created_at: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          content: Json
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: Json
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          body: string
          created_at: string
          email: string
          id: string
          name: string
          resolved_at: string | null
          subject: string | null
        }
        Insert: {
          body: string
          created_at?: string
          email: string
          id?: string
          name: string
          resolved_at?: string | null
          subject?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          email?: string
          id?: string
          name?: string
          resolved_at?: string | null
          subject?: string | null
        }
        Relationships: []
      }
      contacts: {
        Row: {
          created_at: string
          deleted_at: string | null
          favorite: boolean
          id: string
          is_private: boolean
          label: string | null
          name: string
          notes: string | null
          phone: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          favorite?: boolean
          id?: string
          is_private?: boolean
          label?: string | null
          name: string
          notes?: string | null
          phone: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          favorite?: boolean
          id?: string
          is_private?: boolean
          label?: string | null
          name?: string
          notes?: string | null
          phone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      document_actionables: {
        Row: {
          all_day: boolean
          appointment_id: string | null
          created_at: string
          detail: string | null
          document_id: string
          due_date: string | null
          due_time: string | null
          fingerprint: string
          id: string
          kind: string
          lead_days: number
          status: string
          summary_version: number
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          all_day?: boolean
          appointment_id?: string | null
          created_at?: string
          detail?: string | null
          document_id: string
          due_date?: string | null
          due_time?: string | null
          fingerprint: string
          id?: string
          kind?: string
          lead_days?: number
          status?: string
          summary_version?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          all_day?: boolean
          appointment_id?: string | null
          created_at?: string
          detail?: string | null
          document_id?: string
          due_date?: string | null
          due_time?: string | null
          fingerprint?: string
          id?: string
          kind?: string
          lead_days?: number
          status?: string
          summary_version?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_actionables_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_actionables_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      document_buckets: {
        Row: {
          area_slug: string | null
          color: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          position: number
          updated_at: string
          user_id: string
        }
        Insert: {
          area_slug?: string | null
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          position?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          area_slug?: string | null
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      document_links: {
        Row: {
          created_at: string
          document_id: string
          entity_id: string
          entity_type: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          document_id: string
          entity_id: string
          entity_type: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          document_id?: string
          entity_id?: string
          entity_type?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_links_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      document_summary_versions: {
        Row: {
          created_at: string
          document_id: string
          id: string
          summary: string
          summary_json: Json | null
          summary_model: string | null
          user_id: string
          version: number
        }
        Insert: {
          created_at?: string
          document_id: string
          id?: string
          summary: string
          summary_json?: Json | null
          summary_model?: string | null
          user_id: string
          version: number
        }
        Update: {
          created_at?: string
          document_id?: string
          id?: string
          summary?: string
          summary_json?: Json | null
          summary_model?: string | null
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_summary_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          area_slug: string | null
          bucket_id: string | null
          category: string
          created_at: string
          deleted_at: string | null
          description: string | null
          doc_date: string | null
          expense_id: string | null
          file_name: string
          file_size: number
          id: string
          is_private: boolean
          mime_type: string | null
          storage_path: string
          summarized_at: string | null
          summary: string | null
          summary_error: string | null
          summary_json: Json | null
          summary_model: string | null
          summary_version: number
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          area_slug?: string | null
          bucket_id?: string | null
          category?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          doc_date?: string | null
          expense_id?: string | null
          file_name: string
          file_size?: number
          id?: string
          is_private?: boolean
          mime_type?: string | null
          storage_path: string
          summarized_at?: string | null
          summary?: string | null
          summary_error?: string | null
          summary_json?: Json | null
          summary_model?: string | null
          summary_version?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          area_slug?: string | null
          bucket_id?: string | null
          category?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          doc_date?: string | null
          expense_id?: string | null
          file_name?: string
          file_size?: number
          id?: string
          is_private?: boolean
          mime_type?: string | null
          storage_path?: string
          summarized_at?: string | null
          summary?: string | null
          summary_error?: string | null
          summary_json?: Json | null
          summary_model?: string | null
          summary_version?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_bucket_id_fkey"
            columns: ["bucket_id"]
            isOneToOne: false
            referencedRelation: "document_buckets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      email_intake_log: {
        Row: {
          command: string | null
          created_at: string
          detail: string
          id: string
          message_id: string
          sender: string
          status: string
          subject: string
          user_id: string | null
        }
        Insert: {
          command?: string | null
          created_at?: string
          detail?: string
          id?: string
          message_id: string
          sender?: string
          status?: string
          subject?: string
          user_id?: string | null
        }
        Update: {
          command?: string | null
          created_at?: string
          detail?: string
          id?: string
          message_id?: string
          sender?: string
          status?: string
          subject?: string
          user_id?: string | null
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          archived_at: string | null
          category: string | null
          created_at: string
          due_date: string | null
          id: string
          is_private: boolean
          name: string
          paid: boolean
          payment_account_last4: string | null
          payment_account_name: string | null
          recurrence: string
          reimbursable: boolean
          reimburse_from: string | null
          reimbursed_at: string | null
          submitted_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          amount?: number
          archived_at?: string | null
          category?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          is_private?: boolean
          name: string
          paid?: boolean
          payment_account_last4?: string | null
          payment_account_name?: string | null
          recurrence?: string
          reimbursable?: boolean
          reimburse_from?: string | null
          reimbursed_at?: string | null
          submitted_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          archived_at?: string | null
          category?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          is_private?: boolean
          name?: string
          paid?: boolean
          payment_account_last4?: string | null
          payment_account_name?: string | null
          recurrence?: string
          reimbursable?: boolean
          reimburse_from?: string | null
          reimbursed_at?: string | null
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      families: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          seat_limit: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name?: string
          owner_id: string
          seat_limit?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          seat_limit?: number
          updated_at?: string
        }
        Relationships: []
      }
      family_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          family_id: string
          id: string
          invited_by: string
          token: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          family_id: string
          id?: string
          invited_by: string
          token?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          family_id?: string
          id?: string
          invited_by?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_invitations_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_tokens: {
        Row: {
          access_token: string
          calendar_id: string
          created_at: string
          expires_at: string
          google_email: string | null
          refresh_token: string
          scope: string | null
          token_type: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token: string
          calendar_id?: string
          created_at?: string
          expires_at: string
          google_email?: string | null
          refresh_token: string
          scope?: string | null
          token_type?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          calendar_id?: string
          created_at?: string
          expires_at?: string
          google_email?: string | null
          refresh_token?: string
          scope?: string | null
          token_type?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      grocery_items: {
        Row: {
          aisle: string | null
          category: string
          checked: boolean
          checked_at: string | null
          created_at: string
          est_price: number | null
          id: string
          is_private: boolean
          name: string
          note: string | null
          position: number
          qty: number
          unit: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          aisle?: string | null
          category?: string
          checked?: boolean
          checked_at?: string | null
          created_at?: string
          est_price?: number | null
          id?: string
          is_private?: boolean
          name: string
          note?: string | null
          position?: number
          qty?: number
          unit?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          aisle?: string | null
          category?: string
          checked?: boolean
          checked_at?: string | null
          created_at?: string
          est_price?: number | null
          id?: string
          is_private?: boolean
          name?: string
          note?: string | null
          position?: number
          qty?: number
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      outbound_call_retries: {
        Row: {
          attempts: number
          call_id: string | null
          contact_name: string | null
          created_at: string
          documents: Json
          first_message: string | null
          id: string
          last_diagnosis: Json | null
          last_error: string | null
          max_attempts: number
          next_attempt_at: string
          purpose: string | null
          requested_at: string | null
          resolved_at: string | null
          status: string
          to_number: string
          updated_at: string
          user_id: string
        }
        Insert: {
          attempts?: number
          call_id?: string | null
          contact_name?: string | null
          created_at?: string
          documents?: Json
          first_message?: string | null
          id?: string
          last_diagnosis?: Json | null
          last_error?: string | null
          max_attempts?: number
          next_attempt_at?: string
          purpose?: string | null
          requested_at?: string | null
          resolved_at?: string | null
          status?: string
          to_number: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          call_id?: string | null
          contact_name?: string | null
          created_at?: string
          documents?: Json
          first_message?: string | null
          id?: string
          last_diagnosis?: Json | null
          last_error?: string | null
          max_attempts?: number
          next_attempt_at?: string
          purpose?: string | null
          requested_at?: string | null
          resolved_at?: string | null
          status?: string
          to_number?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pawn_items: {
        Row: {
          amount: number
          created_at: string
          deadline: string | null
          deleted_at: string | null
          id: string
          is_private: boolean
          item: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount?: number
          created_at?: string
          deadline?: string | null
          deleted_at?: string | null
          id?: string
          is_private?: boolean
          item: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          deadline?: string | null
          deleted_at?: string | null
          id?: string
          is_private?: boolean
          item?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      priorities: {
        Row: {
          created_at: string
          deleted_at: string | null
          done: boolean
          due_date: string | null
          id: string
          is_private: boolean
          note: string | null
          position: number
          recurrence: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          done?: boolean
          due_date?: string | null
          id?: string
          is_private?: boolean
          note?: string | null
          position?: number
          recurrence?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          done?: boolean
          due_date?: string | null
          id?: string
          is_private?: boolean
          note?: string | null
          position?: number
          recurrence?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          assistant_look: string | null
          birthday: string | null
          created_at: string
          email: string | null
          full_name: string | null
          notes: string | null
          phone: string | null
          preferred_name: string | null
          pronouns: string | null
          sidebar_layout: Json
          slack_email: string | null
          timezone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          address?: string | null
          assistant_look?: string | null
          birthday?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          notes?: string | null
          phone?: string | null
          preferred_name?: string | null
          pronouns?: string | null
          sidebar_layout?: Json
          slack_email?: string | null
          timezone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          assistant_look?: string | null
          birthday?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          notes?: string | null
          phone?: string | null
          preferred_name?: string | null
          pronouns?: string | null
          sidebar_layout?: Json
          slack_email?: string | null
          timezone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      slack_intake_log: {
        Row: {
          channel: string
          channel_type: string
          command: string | null
          created_at: string
          detail: string
          event_id: string | null
          id: string
          message_ts: string
          sender: string
          slack_user: string
          status: string
          text: string
          user_id: string | null
        }
        Insert: {
          channel?: string
          channel_type?: string
          command?: string | null
          created_at?: string
          detail?: string
          event_id?: string | null
          id?: string
          message_ts: string
          sender?: string
          slack_user?: string
          status?: string
          text?: string
          user_id?: string | null
        }
        Update: {
          channel?: string
          channel_type?: string
          command?: string | null
          created_at?: string
          detail?: string
          event_id?: string | null
          id?: string
          message_ts?: string
          sender?: string
          slack_user?: string
          status?: string
          text?: string
          user_id?: string | null
        }
        Relationships: []
      }
      slack_thread_turns: {
        Row: {
          channel: string
          content: string
          created_at: string
          id: string
          role: string
          thread_ts: string
          tools: string[] | null
          user_id: string
        }
        Insert: {
          channel: string
          content: string
          created_at?: string
          id?: string
          role: string
          thread_ts: string
          tools?: string[] | null
          user_id: string
        }
        Update: {
          channel?: string
          content?: string
          created_at?: string
          id?: string
          role?: string
          thread_ts?: string
          tools?: string[] | null
          user_id?: string
        }
        Relationships: []
      }
      slack_user_links: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          slack_email: string | null
          slack_user_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          slack_email?: string | null
          slack_user_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          slack_email?: string | null
          slack_user_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          family_id: string | null
          id: string
          plan: string
          seat_role: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          trial_ends_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          family_id?: string | null
          id?: string
          plan?: string
          seat_role?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          family_id?: string | null
          id?: string
          plan?: string
          seat_role?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      task_areas: {
        Row: {
          archived: boolean
          color: string | null
          created_at: string
          icon: string
          id: string
          name: string
          position: number
          slug: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived?: boolean
          color?: string | null
          created_at?: string
          icon?: string
          id?: string
          name: string
          position?: number
          slug: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          color?: string | null
          created_at?: string
          icon?: string
          id?: string
          name?: string
          position?: number
          slug?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          area: string
          created_at: string
          deleted_at: string | null
          done: boolean
          due_date: string | null
          id: string
          is_private: boolean
          project: string | null
          recurrence: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          area: string
          created_at?: string
          deleted_at?: string | null
          done?: boolean
          due_date?: string | null
          id?: string
          is_private?: boolean
          project?: string | null
          recurrence?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          area?: string
          created_at?: string
          deleted_at?: string | null
          done?: boolean
          due_date?: string | null
          id?: string
          is_private?: boolean
          project?: string | null
          recurrence?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_seeded: {
        Row: {
          seeded_at: string
          user_id: string
        }
        Insert: {
          seeded_at?: string
          user_id: string
        }
        Update: {
          seeded_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vault_notes: {
        Row: {
          body: string
          created_at: string
          deleted_at: string | null
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vault_pins: {
        Row: {
          pin_hash: string
          updated_at: string
          user_id: string
        }
        Insert: {
          pin_hash: string
          updated_at?: string
          user_id: string
        }
        Update: {
          pin_hash?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      voice_sessions: {
        Row: {
          conversation_id: string | null
          created_at: string
          expires_at: string
          id: string
          revoked_at: string | null
          token_hash: string
          updated_at: string
          user_id: string
          vault_unlocked_until: string | null
        }
        Insert: {
          conversation_id?: string | null
          created_at?: string
          expires_at: string
          id?: string
          revoked_at?: string | null
          token_hash: string
          updated_at?: string
          user_id: string
          vault_unlocked_until?: string | null
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          token_hash?: string
          updated_at?: string
          user_id?: string
          vault_unlocked_until?: string | null
        }
        Relationships: []
      }
      voice_tool_calls: {
        Row: {
          args: Json
          conversation_id: string | null
          created_at: string
          error_code: string | null
          error_message: string | null
          id: string
          latency_ms: number | null
          ok: boolean
          tool: string
          user_id: string | null
        }
        Insert: {
          args?: Json
          conversation_id?: string | null
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          id?: string
          latency_ms?: number | null
          ok: boolean
          tool: string
          user_id?: string | null
        }
        Update: {
          args?: Json
          conversation_id?: string | null
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          id?: string
          latency_ms?: number | null
          ok?: boolean
          tool?: string
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_family_invitation: { Args: { _token: string }; Returns: string }
      admin_clear_agent_assignment: {
        Args: { _user: string }
        Returns: undefined
      }
      admin_end_trial: { Args: { _user: string }; Returns: undefined }
      admin_grant_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"]; _user: string }
        Returns: undefined
      }
      admin_list_agent_assignments: {
        Args: { _limit?: number; _search?: string }
        Returns: {
          active: boolean
          agent_id: string
          assigned_by_email: string
          email: string
          label: string
          notes: string
          persona_email: string
          persona_name: string
          phone_number: string
          phone_number_id: string
          plan: string
          status: string
          updated_at: string
          user_id: string
        }[]
      }
      admin_list_audit: {
        Args: { _limit?: number }
        Returns: {
          action: string
          actor: string
          actor_email: string
          created_at: string
          details: Json
          id: string
          target_email: string
          target_user: string
        }[]
      }
      admin_list_families: {
        Args: never
        Returns: {
          created_at: string
          family_id: string
          name: string
          owner_email: string
          owner_id: string
          seat_limit: number
          seats_used: number
        }[]
      }
      admin_list_messages: {
        Args: { _only_open?: boolean }
        Returns: {
          body: string
          created_at: string
          email: string
          id: string
          name: string
          resolved_at: string | null
          subject: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "contact_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_users: {
        Args: { _limit?: number; _search?: string }
        Returns: {
          created_at: string
          email: string
          family_id: string
          is_admin: boolean
          last_sign_in_at: string
          plan: string
          seat_role: string
          status: string
          trial_ends_at: string
          user_id: string
        }[]
      }
      admin_list_voice_calls: {
        Args: { _limit?: number; _only_errors?: boolean; _tool?: string }
        Returns: {
          actor_email: string
          args: Json
          conversation_id: string
          created_at: string
          error_code: string
          error_message: string
          id: string
          latency_ms: number
          ok: boolean
          tool: string
          user_id: string
        }[]
      }
      admin_override_subscription: {
        Args: {
          _plan: string
          _status: string
          _trial_ends_at: string
          _user: string
        }
        Returns: undefined
      }
      admin_overview: { Args: never; Returns: Json }
      admin_resolve_message: {
        Args: { _id: string; _resolved: boolean }
        Returns: undefined
      }
      admin_revoke_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"]; _user: string }
        Returns: undefined
      }
      admin_set_agent_assignment:
        | {
            Args: {
              _active?: boolean
              _agent_id: string
              _label?: string
              _notes?: string
              _phone_number_id?: string
              _user: string
            }
            Returns: undefined
          }
        | {
            Args: {
              _active?: boolean
              _agent_id: string
              _label?: string
              _notes?: string
              _persona_email?: string
              _persona_name?: string
              _phone_number?: string
              _phone_number_id?: string
              _user: string
            }
            Returns: undefined
          }
      advance_recurrence: { Args: { _d: string; _r: string }; Returns: string }
      current_entitlements: {
        Args: never
        Returns: {
          is_premium: boolean
          is_trialing: boolean
          plan: string
          status: string
          trial_ends_at: string
        }[]
      }
      ensure_family_for_owner: { Args: never; Returns: string }
      family_members_for_owner: {
        Args: never
        Returns: {
          email: string
          joined_at: string
          seat_role: string
          user_id: string
        }[]
      }
      family_seat_count: { Args: { _family_id: string }; Returns: number }
      get_invitation_by_token: {
        Args: { _token: string }
        Returns: {
          accepted_at: string
          email: string
          expires_at: string
          family_id: string
          family_name: string
          id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      invite_family_member: {
        Args: { _email: string }
        Returns: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          family_id: string
          id: string
          invited_by: string
          token: string
        }
        SetofOptions: {
          from: "*"
          to: "family_invitations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      leave_family: { Args: never; Returns: undefined }
      resolve_agent_for_user: {
        Args: { _user: string }
        Returns: {
          agent_id: string
          label: string
          phone_number_id: string
        }[]
      }
      resolve_voice_session: {
        Args: { _token_hash: string }
        Returns: {
          session_id: string
          user_id: string
          vault_unlocked: boolean
        }[]
      }
      revoke_family_member: { Args: { _member: string }; Returns: undefined }
      roll_recurring_items: { Args: never; Returns: Json }
      seed_initial_data: { Args: never; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
