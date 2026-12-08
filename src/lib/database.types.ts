export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      access_requests: {
        Row: {
          applicant_reply: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_reason: string | null;
          email: string;
          first_name: string;
          grad_year: number;
          id: string;
          info_request: string | null;
          institution_id: string;
          last_name: string;
          maiden_name: string | null;
          note: string | null;
          profile_id: string | null;
          school_student_id: string | null;
          source: Database["public"]["Enums"]["request_source"];
          status: Database["public"]["Enums"]["request_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          applicant_reply?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          email: string;
          first_name: string;
          grad_year: number;
          id?: string;
          info_request?: string | null;
          institution_id: string;
          last_name: string;
          maiden_name?: string | null;
          note?: string | null;
          profile_id?: string | null;
          school_student_id?: string | null;
          source?: Database["public"]["Enums"]["request_source"];
          status?: Database["public"]["Enums"]["request_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          applicant_reply?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          email?: string;
          first_name?: string;
          grad_year?: number;
          id?: string;
          info_request?: string | null;
          institution_id?: string;
          last_name?: string;
          maiden_name?: string | null;
          note?: string | null;
          profile_id?: string | null;
          school_student_id?: string | null;
          source?: Database["public"]["Enums"]["request_source"];
          status?: Database["public"]["Enums"]["request_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "access_requests_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "access_requests_profile_fk";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "alumni_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      alumni_education: {
        Row: {
          created_at: string;
          degree: string | null;
          field_of_study: string | null;
          graduation_year: number | null;
          id: string;
          institution_id: string;
          profile_id: string;
          school: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          degree?: string | null;
          field_of_study?: string | null;
          graduation_year?: number | null;
          id?: string;
          institution_id: string;
          profile_id: string;
          school: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          degree?: string | null;
          field_of_study?: string | null;
          graduation_year?: number | null;
          id?: string;
          institution_id?: string;
          profile_id?: string;
          school?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "alumni_education_profile_id_institution_id_fkey";
            columns: ["profile_id", "institution_id"];
            isOneToOne: false;
            referencedRelation: "alumni_profiles";
            referencedColumns: ["id", "institution_id"];
          },
        ];
      };
      alumni_experience: {
        Row: {
          career_field_id: string | null;
          created_at: string;
          employer: string | null;
          end_month: number | null;
          end_year: number | null;
          id: string;
          institution_id: string;
          is_current: boolean;
          job_title: string;
          location: string | null;
          profile_id: string;
          sort_order: number;
          start_month: number | null;
          start_year: number | null;
        };
        ComputedFields: never;
        Insert: {
          career_field_id?: string | null;
          created_at?: string;
          employer?: string | null;
          end_month?: number | null;
          end_year?: number | null;
          id?: string;
          institution_id: string;
          is_current?: boolean;
          job_title: string;
          location?: string | null;
          profile_id: string;
          sort_order?: number;
          start_month?: number | null;
          start_year?: number | null;
        };
        Update: {
          career_field_id?: string | null;
          created_at?: string;
          employer?: string | null;
          end_month?: number | null;
          end_year?: number | null;
          id?: string;
          institution_id?: string;
          is_current?: boolean;
          job_title?: string;
          location?: string | null;
          profile_id?: string;
          sort_order?: number;
          start_month?: number | null;
          start_year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "alumni_experience_career_field_id_fkey";
            columns: ["career_field_id"];
            isOneToOne: false;
            referencedRelation: "career_fields";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "alumni_experience_profile_id_institution_id_fkey";
            columns: ["profile_id", "institution_id"];
            isOneToOne: false;
            referencedRelation: "alumni_profiles";
            referencedColumns: ["id", "institution_id"];
          },
        ];
      };
      alumni_private: {
        Row: {
          admin_notes: string | null;
          created_at: string;
          institution_id: string;
          maiden_name: string | null;
          profile_id: string;
          school_student_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          admin_notes?: string | null;
          created_at?: string;
          institution_id: string;
          maiden_name?: string | null;
          profile_id: string;
          school_student_id?: string | null;
          updated_at?: string;
        };
        Update: {
          admin_notes?: string | null;
          created_at?: string;
          institution_id?: string;
          maiden_name?: string | null;
          profile_id?: string;
          school_student_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "alumni_private_profile_id_institution_id_fkey";
            columns: ["profile_id", "institution_id"];
            isOneToOne: false;
            referencedRelation: "alumni_profiles";
            referencedColumns: ["id", "institution_id"];
          },
        ];
      };
      alumni_profiles: {
        Row: {
          bio: string | null;
          career_field_id: string | null;
          career_field_other: string | null;
          city: string | null;
          confirmation_due_at: string | null;
          country: string | null;
          created_at: string;
          deleted_at: string | null;
          employer: string | null;
          first_name: string;
          grad_year: number;
          id: string;
          institution_id: string;
          job_title: string | null;
          languages: string[];
          last_confirmed_at: string | null;
          last_name: string;
          onboarding_completed_at: string | null;
          onboarding_step: number;
          preferred_name: string | null;
          published_at: string | null;
          status: Database["public"]["Enums"]["profile_status"];
          updated_at: string;
          user_id: string | null;
          visibility: Database["public"]["Enums"]["profile_visibility"];
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          career_field_id?: string | null;
          career_field_other?: string | null;
          city?: string | null;
          confirmation_due_at?: string | null;
          country?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          employer?: string | null;
          first_name: string;
          grad_year: number;
          id?: string;
          institution_id: string;
          job_title?: string | null;
          languages?: string[];
          last_confirmed_at?: string | null;
          last_name: string;
          onboarding_completed_at?: string | null;
          onboarding_step?: number;
          preferred_name?: string | null;
          published_at?: string | null;
          status?: Database["public"]["Enums"]["profile_status"];
          updated_at?: string;
          user_id?: string | null;
          visibility?: Database["public"]["Enums"]["profile_visibility"];
        };
        Update: {
          bio?: string | null;
          career_field_id?: string | null;
          career_field_other?: string | null;
          city?: string | null;
          confirmation_due_at?: string | null;
          country?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          employer?: string | null;
          first_name?: string;
          grad_year?: number;
          id?: string;
          institution_id?: string;
          job_title?: string | null;
          languages?: string[];
          last_confirmed_at?: string | null;
          last_name?: string;
          onboarding_completed_at?: string | null;
          onboarding_step?: number;
          preferred_name?: string | null;
          published_at?: string | null;
          status?: Database["public"]["Enums"]["profile_status"];
          updated_at?: string;
          user_id?: string | null;
          visibility?: Database["public"]["Enums"]["profile_visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "alumni_profiles_career_field_id_fkey";
            columns: ["career_field_id"];
            isOneToOne: false;
            referencedRelation: "career_fields";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "alumni_profiles_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      alumni_yeshiva: {
        Row: {
          created_at: string;
          end_year: number | null;
          id: string;
          institution_id: string;
          location: string | null;
          name: string;
          profile_id: string;
          sort_order: number;
          start_year: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          end_year?: number | null;
          id?: string;
          institution_id: string;
          location?: string | null;
          name: string;
          profile_id: string;
          sort_order?: number;
          start_year?: number | null;
        };
        Update: {
          created_at?: string;
          end_year?: number | null;
          id?: string;
          institution_id?: string;
          location?: string | null;
          name?: string;
          profile_id?: string;
          sort_order?: number;
          start_year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "alumni_yeshiva_profile_id_institution_id_fkey";
            columns: ["profile_id", "institution_id"];
            isOneToOne: false;
            referencedRelation: "alumni_profiles";
            referencedColumns: ["id", "institution_id"];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_kind: string;
          actor_user_id: string | null;
          created_at: string;
          id: number;
          institution_id: string | null;
          metadata: NonNullable<Json>;
          target_id: string | null;
          target_type: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_kind: string;
          actor_user_id?: string | null;
          created_at?: string;
          id?: never;
          institution_id?: string | null;
          metadata?: NonNullable<Json>;
          target_id?: string | null;
          target_type?: string | null;
        };
        Update: {
          action?: string;
          actor_kind?: string;
          actor_user_id?: string | null;
          created_at?: string;
          id?: never;
          institution_id?: string | null;
          metadata?: NonNullable<Json>;
          target_id?: string | null;
          target_type?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      career_fields: {
        Row: {
          id: string;
          institution_id: string | null;
          is_active: boolean;
          key: string;
          label_en: string;
          label_fr: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          institution_id?: string | null;
          is_active?: boolean;
          key: string;
          label_en: string;
          label_fr: string;
          sort_order?: number;
        };
        Update: {
          id?: string;
          institution_id?: string | null;
          is_active?: boolean;
          key?: string;
          label_en?: string;
          label_fr?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "career_fields_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      confirmation_requests: {
        Row: {
          confirmed_at: string | null;
          created_at: string;
          due_at: string;
          id: string;
          institution_id: string;
          last_sent_at: string | null;
          profile_id: string;
          reminders_sent: number;
          status: string;
          token_hash: string | null;
        };
        ComputedFields: never;
        Insert: {
          confirmed_at?: string | null;
          created_at?: string;
          due_at: string;
          id?: string;
          institution_id: string;
          last_sent_at?: string | null;
          profile_id: string;
          reminders_sent?: number;
          status?: string;
          token_hash?: string | null;
        };
        Update: {
          confirmed_at?: string | null;
          created_at?: string;
          due_at?: string;
          id?: string;
          institution_id?: string;
          last_sent_at?: string | null;
          profile_id?: string;
          reminders_sent?: number;
          status?: string;
          token_hash?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "confirmation_requests_profile_id_institution_id_fkey";
            columns: ["profile_id", "institution_id"];
            isOneToOne: false;
            referencedRelation: "alumni_profiles";
            referencedColumns: ["id", "institution_id"];
          },
        ];
      };
      consents: {
        Row: {
          accepted_at: string;
          document: Database["public"]["Enums"]["consent_document"];
          id: string;
          institution_id: string;
          user_id: string;
          version: string;
          withdrawn_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          document: Database["public"]["Enums"]["consent_document"];
          id?: string;
          institution_id: string;
          user_id: string;
          version: string;
          withdrawn_at?: string | null;
        };
        Update: {
          accepted_at?: string;
          document?: Database["public"]["Enums"]["consent_document"];
          id?: string;
          institution_id?: string;
          user_id?: string;
          version?: string;
          withdrawn_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "consents_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      contact_events: {
        Row: {
          channel: Database["public"]["Enums"]["channel_type"];
          created_at: string;
          id: string;
          initiator_user_id: string | null;
          institution_id: string;
          recipient_profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          channel: Database["public"]["Enums"]["channel_type"];
          created_at?: string;
          id?: string;
          initiator_user_id?: string | null;
          institution_id: string;
          recipient_profile_id: string;
        };
        Update: {
          channel?: Database["public"]["Enums"]["channel_type"];
          created_at?: string;
          id?: string;
          initiator_user_id?: string | null;
          institution_id?: string;
          recipient_profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contact_events_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contact_events_recipient_profile_id_fkey";
            columns: ["recipient_profile_id"];
            isOneToOne: false;
            referencedRelation: "alumni_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      conversation_members: {
        Row: {
          conversation_id: string;
          institution_id: string;
          is_admin: boolean;
          joined_at: string;
          last_read_at: string | null;
          left_at: string | null;
          muted_until: string | null;
          request_state: Database["public"]["Enums"]["message_request_state"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          conversation_id: string;
          institution_id: string;
          is_admin?: boolean;
          joined_at?: string;
          last_read_at?: string | null;
          left_at?: string | null;
          muted_until?: string | null;
          request_state?: Database["public"]["Enums"]["message_request_state"];
          user_id: string;
        };
        Update: {
          conversation_id?: string;
          institution_id?: string;
          is_admin?: boolean;
          joined_at?: string;
          last_read_at?: string | null;
          left_at?: string | null;
          muted_until?: string | null;
          request_state?: Database["public"]["Enums"]["message_request_state"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversation_members_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          announcements_only: boolean;
          created_at: string;
          created_by: string | null;
          description: string | null;
          direct_key: string | null;
          id: string;
          institution_id: string;
          kind: Database["public"]["Enums"]["conversation_kind"];
          last_message_at: string;
          name: string | null;
          school_last_read_at: string | null;
          staff_run: boolean;
          subject_user_id: string | null;
          is_group_admin: boolean | null;
        };
        ComputedFields: "is_group_admin";
        Insert: {
          announcements_only?: boolean;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          direct_key?: string | null;
          id?: string;
          institution_id: string;
          kind: Database["public"]["Enums"]["conversation_kind"];
          last_message_at?: string;
          name?: string | null;
          school_last_read_at?: string | null;
          staff_run?: boolean;
          subject_user_id?: string | null;
        };
        Update: {
          announcements_only?: boolean;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          direct_key?: string | null;
          id?: string;
          institution_id?: string;
          kind?: Database["public"]["Enums"]["conversation_kind"];
          last_message_at?: string;
          name?: string | null;
          school_last_read_at?: string | null;
          staff_run?: boolean;
          subject_user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "conversations_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      email_events: {
        Row: {
          created_at: string;
          id: string;
          occurred_at: string;
          outbox_id: string | null;
          payload: NonNullable<Json>;
          provider_message_id: string | null;
          type: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          occurred_at: string;
          outbox_id?: string | null;
          payload?: NonNullable<Json>;
          provider_message_id?: string | null;
          type: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          occurred_at?: string;
          outbox_id?: string | null;
          payload?: NonNullable<Json>;
          provider_message_id?: string | null;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_events_outbox_id_fkey";
            columns: ["outbox_id"];
            isOneToOne: false;
            referencedRelation: "email_outbox";
            referencedColumns: ["id"];
          },
        ];
      };
      email_outbox: {
        Row: {
          attempts: number;
          created_at: string;
          id: string;
          institution_id: string | null;
          last_error: string | null;
          locale: Database["public"]["Enums"]["locale"];
          next_attempt_at: string;
          provider_message_id: string | null;
          sent_at: string | null;
          status: Database["public"]["Enums"]["email_status"];
          subject_id: string | null;
          template_key: string;
          to_email: string;
          to_user_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          created_at?: string;
          id?: string;
          institution_id?: string | null;
          last_error?: string | null;
          locale: Database["public"]["Enums"]["locale"];
          next_attempt_at?: string;
          provider_message_id?: string | null;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["email_status"];
          subject_id?: string | null;
          template_key: string;
          to_email: string;
          to_user_id?: string | null;
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          id?: string;
          institution_id?: string | null;
          last_error?: string | null;
          locale?: Database["public"]["Enums"]["locale"];
          next_attempt_at?: string;
          provider_message_id?: string | null;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["email_status"];
          subject_id?: string | null;
          template_key?: string;
          to_email?: string;
          to_user_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_outbox_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      email_suppressions: {
        Row: {
          created_at: string;
          email: string;
          reason: string;
          source_event_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          reason: string;
          source_event_id?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string;
          reason?: string;
          source_event_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_suppressions_source_event_id_fkey";
            columns: ["source_event_id"];
            isOneToOne: false;
            referencedRelation: "email_events";
            referencedColumns: ["id"];
          },
        ];
      };
      email_templates: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          body: string;
          created_at: string;
          edited_by: string | null;
          id: string;
          institution_id: string | null;
          key: Database["public"]["Enums"]["email_template_key"];
          locale: Database["public"]["Enums"]["locale"];
          status: Database["public"]["Enums"]["template_status"];
          subject: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          body: string;
          created_at?: string;
          edited_by?: string | null;
          id?: string;
          institution_id?: string | null;
          key: Database["public"]["Enums"]["email_template_key"];
          locale: Database["public"]["Enums"]["locale"];
          status: Database["public"]["Enums"]["template_status"];
          subject: string;
          updated_at?: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          body?: string;
          created_at?: string;
          edited_by?: string | null;
          id?: string;
          institution_id?: string | null;
          key?: Database["public"]["Enums"]["email_template_key"];
          locale?: Database["public"]["Enums"]["locale"];
          status?: Database["public"]["Enums"]["template_status"];
          subject?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_templates_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      event_invites: {
        Row: {
          created_at: string;
          event_id: string;
          institution_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          institution_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          institution_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_invites_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_invites_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      event_organizers: {
        Row: {
          added_by: string | null;
          created_at: string;
          event_id: string;
          institution_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_by?: string | null;
          created_at?: string;
          event_id: string;
          institution_id: string;
          user_id: string;
        };
        Update: {
          added_by?: string | null;
          created_at?: string;
          event_id?: string;
          institution_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_organizers_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_organizers_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      event_rsvps: {
        Row: {
          answer: Database["public"]["Enums"]["rsvp_answer"];
          created_at: string;
          event_id: string;
          guests: number;
          institution_id: string;
          note: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answer: Database["public"]["Enums"]["rsvp_answer"];
          created_at?: string;
          event_id: string;
          guests?: number;
          institution_id: string;
          note?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          answer?: Database["public"]["Enums"]["rsvp_answer"];
          created_at?: string;
          event_id?: string;
          guests?: number;
          institution_id?: string;
          note?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_rsvps_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_rsvps_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      events: {
        Row: {
          audience: Database["public"]["Enums"]["event_audience"];
          audience_years: number[];
          cancel_message: string | null;
          cancelled_at: string | null;
          capacity: number | null;
          created_at: string;
          created_by: string | null;
          description: string;
          edited_after_review: boolean;
          ends_at: string;
          id: string;
          institution_id: string;
          kind: Database["public"]["Enums"]["event_kind"];
          notified_at: string | null;
          online_url: string | null;
          place_address: string | null;
          place_name: string | null;
          published_at: string | null;
          review_reason: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["event_status"];
          submitted_at: string | null;
          ticket_url: string | null;
          title: string;
          updated_at: string;
          updated_by: string | null;
          queue_audience_emails: number | null;
        };
        ComputedFields: "queue_audience_emails";
        Insert: {
          audience?: Database["public"]["Enums"]["event_audience"];
          audience_years?: number[];
          cancel_message?: string | null;
          cancelled_at?: string | null;
          capacity?: number | null;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          edited_after_review?: boolean;
          ends_at: string;
          id?: string;
          institution_id: string;
          kind: Database["public"]["Enums"]["event_kind"];
          notified_at?: string | null;
          online_url?: string | null;
          place_address?: string | null;
          place_name?: string | null;
          published_at?: string | null;
          review_reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          starts_at: string;
          status?: Database["public"]["Enums"]["event_status"];
          submitted_at?: string | null;
          ticket_url?: string | null;
          title: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          audience?: Database["public"]["Enums"]["event_audience"];
          audience_years?: number[];
          cancel_message?: string | null;
          cancelled_at?: string | null;
          capacity?: number | null;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          edited_after_review?: boolean;
          ends_at?: string;
          id?: string;
          institution_id?: string;
          kind?: Database["public"]["Enums"]["event_kind"];
          notified_at?: string | null;
          online_url?: string | null;
          place_address?: string | null;
          place_name?: string | null;
          published_at?: string | null;
          review_reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          starts_at?: string;
          status?: Database["public"]["Enums"]["event_status"];
          submitted_at?: string | null;
          ticket_url?: string | null;
          title?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "events_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      exports: {
        Row: {
          created_at: string;
          downloaded_at: string | null;
          expires_at: string;
          filters: NonNullable<Json>;
          format: string;
          id: string;
          institution_id: string;
          requested_by: string | null;
          row_count: number | null;
          storage_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          downloaded_at?: string | null;
          expires_at?: string;
          filters?: NonNullable<Json>;
          format: string;
          id?: string;
          institution_id: string;
          requested_by?: string | null;
          row_count?: number | null;
          storage_path?: string | null;
        };
        Update: {
          created_at?: string;
          downloaded_at?: string | null;
          expires_at?: string;
          filters?: NonNullable<Json>;
          format?: string;
          id?: string;
          institution_id?: string;
          requested_by?: string | null;
          row_count?: number | null;
          storage_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "exports_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      institution_memberships: {
        Row: {
          created_at: string;
          id: string;
          institution_id: string;
          role: Database["public"]["Enums"]["member_role"];
          status: Database["public"]["Enums"]["member_status"];
          status_changed_at: string | null;
          status_changed_by: string | null;
          status_reason: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          institution_id: string;
          role: Database["public"]["Enums"]["member_role"];
          status?: Database["public"]["Enums"]["member_status"];
          status_changed_at?: string | null;
          status_changed_by?: string | null;
          status_reason?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          institution_id?: string;
          role?: Database["public"]["Enums"]["member_role"];
          status?: Database["public"]["Enums"]["member_status"];
          status_changed_at?: string | null;
          status_changed_by?: string | null;
          status_reason?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "institution_memberships_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      institutions: {
        Row: {
          alumni_messages_enabled: boolean;
          branding: NonNullable<Json>;
          confirmation_interval_months: number;
          created_at: string;
          custom_domain: string | null;
          default_locale: Database["public"]["Enums"]["locale"];
          email_display_name: string | null;
          features: NonNullable<Json>;
          id: string;
          messages_enabled: boolean;
          name: string;
          reply_to_email: string | null;
          slug: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          alumni_messages_enabled?: boolean;
          branding?: NonNullable<Json>;
          confirmation_interval_months?: number;
          created_at?: string;
          custom_domain?: string | null;
          default_locale?: Database["public"]["Enums"]["locale"];
          email_display_name?: string | null;
          features?: NonNullable<Json>;
          id?: string;
          messages_enabled?: boolean;
          name: string;
          reply_to_email?: string | null;
          slug: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          alumni_messages_enabled?: boolean;
          branding?: NonNullable<Json>;
          confirmation_interval_months?: number;
          created_at?: string;
          custom_domain?: string | null;
          default_locale?: Database["public"]["Enums"]["locale"];
          email_display_name?: string | null;
          features?: NonNullable<Json>;
          id?: string;
          messages_enabled?: boolean;
          name?: string;
          reply_to_email?: string | null;
          slug?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      job_runs: {
        Row: {
          error: string | null;
          finished_at: string | null;
          id: string;
          job: string;
          started_at: string;
          stats: NonNullable<Json>;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          error?: string | null;
          finished_at?: string | null;
          id?: string;
          job: string;
          started_at?: string;
          stats?: NonNullable<Json>;
          status?: string;
        };
        Update: {
          error?: string | null;
          finished_at?: string | null;
          id?: string;
          job?: string;
          started_at?: string;
          stats?: NonNullable<Json>;
          status?: string;
        };
        Relationships: [];
      };
      message_reports: {
        Row: {
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          id: string;
          institution_id: string;
          message_id: string;
          reason: string;
          reporter_id: string | null;
          status: Database["public"]["Enums"]["message_report_status"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          institution_id: string;
          message_id: string;
          reason?: string;
          reporter_id?: string | null;
          status?: Database["public"]["Enums"]["message_report_status"];
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          institution_id?: string;
          message_id?: string;
          reason?: string;
          reporter_id?: string | null;
          status?: Database["public"]["Enums"]["message_report_status"];
        };
        Relationships: [
          {
            foreignKeyName: "message_reports_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_reports_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      message_settings: {
        Row: {
          chosen_at: string | null;
          contact: Database["public"]["Enums"]["message_contact"];
          institution_id: string;
          show_seen: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          chosen_at?: string | null;
          contact?: Database["public"]["Enums"]["message_contact"];
          institution_id: string;
          show_seen?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          chosen_at?: string | null;
          contact?: Database["public"]["Enums"]["message_contact"];
          institution_id?: string;
          show_seen?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_settings_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          body: string | null;
          conversation_id: string;
          created_at: string;
          deleted_at: string | null;
          edited_at: string | null;
          id: string;
          institution_id: string;
          sender_id: string | null;
          sent_as_school: boolean;
          system_event: string | null;
          system_user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          conversation_id: string;
          created_at?: string;
          deleted_at?: string | null;
          edited_at?: string | null;
          id?: string;
          institution_id: string;
          sender_id?: string | null;
          sent_as_school?: boolean;
          system_event?: string | null;
          system_user_id?: string | null;
        };
        Update: {
          body?: string | null;
          conversation_id?: string;
          created_at?: string;
          deleted_at?: string | null;
          edited_at?: string | null;
          id?: string;
          institution_id?: string;
          sender_id?: string | null;
          sent_as_school?: boolean;
          system_event?: string | null;
          system_user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_email_tokens: {
        Row: {
          created_at: string;
          institution_id: string;
          token: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          institution_id: string;
          token?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          institution_id?: string;
          token?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_email_tokens_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_preferences: {
        Row: {
          email: boolean | null;
          institution_id: string;
          push: boolean | null;
          type: Database["public"]["Enums"]["notification_type"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          email?: boolean | null;
          institution_id: string;
          push?: boolean | null;
          type: Database["public"]["Enums"]["notification_type"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          email?: boolean | null;
          institution_id?: string;
          push?: boolean | null;
          type?: Database["public"]["Enums"]["notification_type"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string;
          count: number;
          created_at: string;
          email_outbox_id: string | null;
          id: string;
          institution_id: string;
          link: string;
          read_at: string | null;
          subject_id: string | null;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
          updated_at: string;
          user_id: string;
          visible_at: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string;
          count?: number;
          created_at?: string;
          email_outbox_id?: string | null;
          id?: string;
          institution_id: string;
          link: string;
          read_at?: string | null;
          subject_id?: string | null;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
          updated_at?: string;
          user_id: string;
          visible_at?: string;
        };
        Update: {
          body?: string;
          count?: number;
          created_at?: string;
          email_outbox_id?: string | null;
          id?: string;
          institution_id?: string;
          link?: string;
          read_at?: string | null;
          subject_id?: string | null;
          title?: string;
          type?: Database["public"]["Enums"]["notification_type"];
          updated_at?: string;
          user_id?: string;
          visible_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      offer_types: {
        Row: {
          audience: string;
          id: string;
          institution_id: string | null;
          is_active: boolean;
          key: string;
          label_en: string;
          label_fr: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          audience?: string;
          id?: string;
          institution_id?: string | null;
          is_active?: boolean;
          key: string;
          label_en: string;
          label_fr: string;
          sort_order?: number;
        };
        Update: {
          audience?: string;
          id?: string;
          institution_id?: string | null;
          is_active?: boolean;
          key?: string;
          label_en?: string;
          label_fr?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "offer_types_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_access_grants: {
        Row: {
          created_at: string;
          expires_at: string;
          id: string;
          institution_id: string;
          reason: string;
          revoked_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at: string;
          id?: string;
          institution_id: string;
          reason: string;
          revoked_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          institution_id?: string;
          reason?: string;
          revoked_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "platform_access_grants_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "platform_access_grants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "platform_admins";
            referencedColumns: ["user_id"];
          },
        ];
      };
      platform_admins: {
        Row: {
          created_at: string;
          created_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      post_link_clicks: {
        Row: {
          clicked_on: string;
          created_at: string;
          id: string;
          institution_id: string;
          post_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          clicked_on: string;
          created_at?: string;
          id?: string;
          institution_id: string;
          post_id: string;
          user_id: string;
        };
        Update: {
          clicked_on?: string;
          created_at?: string;
          id?: string;
          institution_id?: string;
          post_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "post_link_clicks_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "post_link_clicks_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "school_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_confirmations: {
        Row: {
          actor_user_id: string | null;
          created_at: string;
          id: string;
          institution_id: string;
          profile_id: string;
          source: Database["public"]["Enums"]["confirmation_source"];
        };
        ComputedFields: never;
        Insert: {
          actor_user_id?: string | null;
          created_at?: string;
          id?: string;
          institution_id: string;
          profile_id: string;
          source: Database["public"]["Enums"]["confirmation_source"];
        };
        Update: {
          actor_user_id?: string | null;
          created_at?: string;
          id?: string;
          institution_id?: string;
          profile_id?: string;
          source?: Database["public"]["Enums"]["confirmation_source"];
        };
        Relationships: [
          {
            foreignKeyName: "profile_confirmations_profile_id_institution_id_fkey";
            columns: ["profile_id", "institution_id"];
            isOneToOne: false;
            referencedRelation: "alumni_profiles";
            referencedColumns: ["id", "institution_id"];
          },
        ];
      };
      profile_contact_channels: {
        Row: {
          created_at: string;
          id: string;
          institution_id: string;
          is_public: boolean;
          profile_id: string;
          sort_order: number;
          type: Database["public"]["Enums"]["channel_type"];
          value: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          institution_id: string;
          is_public?: boolean;
          profile_id: string;
          sort_order?: number;
          type: Database["public"]["Enums"]["channel_type"];
          value: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          institution_id?: string;
          is_public?: boolean;
          profile_id?: string;
          sort_order?: number;
          type?: Database["public"]["Enums"]["channel_type"];
          value?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profile_contact_channels_profile_id_institution_id_fkey";
            columns: ["profile_id", "institution_id"];
            isOneToOne: false;
            referencedRelation: "alumni_profiles";
            referencedColumns: ["id", "institution_id"];
          },
        ];
      };
      profile_offers: {
        Row: {
          institution_id: string;
          offer_type_id: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          institution_id: string;
          offer_type_id: string;
          profile_id: string;
        };
        Update: {
          institution_id?: string;
          offer_type_id?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profile_offers_offer_type_id_fkey";
            columns: ["offer_type_id"];
            isOneToOne: false;
            referencedRelation: "offer_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profile_offers_profile_id_institution_id_fkey";
            columns: ["profile_id", "institution_id"];
            isOneToOne: false;
            referencedRelation: "alumni_profiles";
            referencedColumns: ["id", "institution_id"];
          },
        ];
      };
      push_outbox: {
        Row: {
          attempts: number;
          created_at: string;
          id: string;
          last_error: string | null;
          last_status: number | null;
          next_attempt_at: string;
          notification_id: string;
          sent_at: string | null;
          status: Database["public"]["Enums"]["push_status"];
          subscription_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          last_status?: number | null;
          next_attempt_at?: string;
          notification_id: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["push_status"];
          subscription_id: string;
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          last_status?: number | null;
          next_attempt_at?: string;
          notification_id?: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["push_status"];
          subscription_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_outbox_notification_id_fkey";
            columns: ["notification_id"];
            isOneToOne: false;
            referencedRelation: "notifications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "push_outbox_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "push_subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          failures: number;
          id: string;
          institution_id: string;
          label: string;
          last_success_at: string | null;
          p256dh: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          failures?: number;
          id?: string;
          institution_id: string;
          label?: string;
          last_success_at?: string | null;
          p256dh: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          failures?: number;
          id?: string;
          institution_id?: string;
          label?: string;
          last_success_at?: string | null;
          p256dh?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      rate_limit_counters: {
        Row: {
          count: number;
          key: string;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          count?: number;
          key: string;
          window_start: string;
        };
        Update: {
          count?: number;
          key?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      role_permissions: {
        Row: {
          permission: string;
          role: Database["public"]["Enums"]["member_role"];
        };
        ComputedFields: never;
        Insert: {
          permission: string;
          role: Database["public"]["Enums"]["member_role"];
        };
        Update: {
          permission?: string;
          role?: Database["public"]["Enums"]["member_role"];
        };
        Relationships: [];
      };
      school_pages: {
        Row: {
          about_en: string | null;
          about_fr: string | null;
          address: string | null;
          donate_url: string | null;
          institution_id: string;
          map_url: string | null;
          office_email: string | null;
          office_name: string | null;
          office_phone: string | null;
          social_links: NonNullable<Json>;
          updated_at: string;
          updated_by: string | null;
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          about_en?: string | null;
          about_fr?: string | null;
          address?: string | null;
          donate_url?: string | null;
          institution_id: string;
          map_url?: string | null;
          office_email?: string | null;
          office_name?: string | null;
          office_phone?: string | null;
          social_links?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
          website_url?: string | null;
        };
        Update: {
          about_en?: string | null;
          about_fr?: string | null;
          address?: string | null;
          donate_url?: string | null;
          institution_id?: string;
          map_url?: string | null;
          office_email?: string | null;
          office_name?: string | null;
          office_phone?: string | null;
          social_links?: NonNullable<Json>;
          updated_at?: string;
          updated_by?: string | null;
          website_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "school_pages_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: true;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      school_posts: {
        Row: {
          body: Json | null;
          cover_path: string | null;
          created_at: string;
          created_by: string | null;
          ends_on: string | null;
          external_url: string | null;
          goal_note: string | null;
          id: string;
          institution_id: string;
          kind: Database["public"]["Enums"]["post_kind"];
          notified_at: string | null;
          publish_at: string | null;
          status: Database["public"]["Enums"]["post_status"];
          summary: string | null;
          title: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          body?: Json | null;
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          external_url?: string | null;
          goal_note?: string | null;
          id?: string;
          institution_id: string;
          kind: Database["public"]["Enums"]["post_kind"];
          notified_at?: string | null;
          publish_at?: string | null;
          status?: Database["public"]["Enums"]["post_status"];
          summary?: string | null;
          title: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          body?: Json | null;
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends_on?: string | null;
          external_url?: string | null;
          goal_note?: string | null;
          id?: string;
          institution_id?: string;
          kind?: Database["public"]["Enums"]["post_kind"];
          notified_at?: string | null;
          publish_at?: string | null;
          status?: Database["public"]["Enums"]["post_status"];
          summary?: string | null;
          title?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "school_posts_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_invitations: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          institution_id: string;
          invited_by: string | null;
          revoked_at: string | null;
          role: Database["public"]["Enums"]["member_role"];
          token_hash: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          id?: string;
          institution_id: string;
          invited_by?: string | null;
          revoked_at?: string | null;
          role: Database["public"]["Enums"]["member_role"];
          token_hash?: string | null;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          institution_id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
          role?: Database["public"]["Enums"]["member_role"];
          token_hash?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "staff_invitations_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      user_blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
          institution_id: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
          institution_id: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
          institution_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_blocks_institution_id_fkey";
            columns: ["institution_id"];
            isOneToOne: false;
            referencedRelation: "institutions";
            referencedColumns: ["id"];
          },
        ];
      };
      user_preferences: {
        Row: {
          locale: Database["public"]["Enums"]["locale"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          locale?: Database["public"]["Enums"]["locale"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          locale?: Database["public"]["Enums"]["locale"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_my_staff_invitation: { Args: { p_inst: string }; Returns: string };
      accept_staff_invitation: { Args: { p_token: string }; Returns: string };
      access_request_match_rows: {
        Args: { p_requests: string[] };
        Returns: {
          claimed: boolean;
          first_name: string;
          grad_year: number;
          id_match: boolean;
          last_name: string;
          profile_id: string;
          request_id: string;
          school_student_id: string;
          score: number;
        }[];
      };
      access_request_matches: {
        Args: { p_requests: string[] };
        Returns: {
          claimed: boolean;
          first_name: string;
          grad_year: number;
          id_match: boolean;
          last_name: string;
          profile_id: string;
          request_id: string;
          school_student_id: string;
          score: number;
        }[];
      };
      add_group_members: { Args: { p_conv: string; p_users: string[] }; Returns: number };
      add_group_members_internal: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["conversations"]["Row"],
            Database["public"]["Tables"]["conversations"]["ComputedFields"]
          >;
          p_users: string[];
        };
        Returns: number;
      };
      admin_dashboard: { Args: { p_inst: string; p_since?: string }; Returns: Json };
      admin_export_alumni: {
        Args: {
          p_class_max?: number;
          p_class_min?: number;
          p_inst: string;
          p_query?: string;
          p_state?: string;
        };
        Returns: {
          career_field_en: string;
          career_field_fr: string;
          city: string;
          country: string;
          email: string;
          employer: string;
          first_name: string;
          grad_year: number;
          id: string;
          job_title: string;
          last_confirmed_at: string;
          last_name: string;
          maiden_name: string;
          preferred_name: string;
          school_student_id: string;
          state: string;
        }[];
      };
      admin_profile_email: { Args: { p_profile: string }; Returns: string };
      admin_roster: {
        Args: {
          p_class_max?: number;
          p_class_min?: number;
          p_inst: string;
          p_limit?: number;
          p_offset?: number;
          p_query?: string;
          p_state?: string;
        };
        Returns: {
          city: string;
          country: string;
          employer: string;
          first_name: string;
          grad_year: number;
          id: string;
          job_title: string;
          last_confirmed_at: string;
          last_name: string;
          preferred_name: string;
          state: string;
          total_count: number;
        }[];
      };
      admin_update_profile: { Args: { p_patch: Json; p_profile: string }; Returns: undefined };
      answer_message_request: { Args: { p_accept: boolean; p_conv: string }; Returns: undefined };
      approve_access_requests: {
        Args: { p_requests: string[] };
        Returns: {
          outcome: string;
          profile_id: string;
          reason: string;
          request_id: string;
        }[];
      };
      approve_email_template: {
        Args: {
          p_inst: string;
          p_key: Database["public"]["Enums"]["email_template_key"];
          p_locale: Database["public"]["Enums"]["locale"];
        };
        Returns: undefined;
      };
      approve_email_template_version: {
        Args: {
          p_body: string;
          p_inst: string;
          p_key: Database["public"]["Enums"]["email_template_key"];
          p_locale: Database["public"]["Enums"]["locale"];
          p_subject: string;
        };
        Returns: undefined;
      };
      archive_post: { Args: { p_post: string }; Returns: undefined };
      assert_conversation: {
        Args: { p_conv: string };
        Returns: {
          announcements_only: boolean;
          created_at: string;
          created_by: string | null;
          description: string | null;
          direct_key: string | null;
          id: string;
          institution_id: string;
          kind: Database["public"]["Enums"]["conversation_kind"];
          last_message_at: string;
          name: string | null;
          school_last_read_at: string | null;
          staff_run: boolean;
          subject_user_id: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "conversations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      assert_last_school_admin_kept: {
        Args: { p_inst: string; p_user: string };
        Returns: undefined;
      };
      assert_messaging: {
        Args: {
          p_inst: string;
          p_kind: Database["public"]["Enums"]["conversation_kind"];
          p_staff_run?: boolean;
        };
        Returns: undefined;
      };
      assert_permission: { Args: { p_inst: string; p_perm: string }; Returns: undefined };
      audit_people: {
        Args: { p_inst: string };
        Returns: {
          kind: string;
          label: string;
          user_id: string;
        }[];
      };
      block_user: {
        Args: { p_block?: boolean; p_inst: string; p_user: string };
        Returns: undefined;
      };
      blocked_between: { Args: { p_a: string; p_b: string; p_inst: string }; Returns: boolean };
      broadcast_message_change: {
        Args: { p_conv: string; p_event: string; p_message: string };
        Returns: undefined;
      };
      can_listen: { Args: { p_topic: string }; Returns: boolean };
      cancel_event: { Args: { p_event: string; p_message?: string }; Returns: number };
      cancel_post_emails: { Args: { p_post: string }; Returns: undefined };
      career_field_allowed: { Args: { p_field: string; p_inst: string }; Returns: boolean };
      change_staff_role: {
        Args: {
          p_inst: string;
          p_role: Database["public"]["Enums"]["member_role"];
          p_user: string;
        };
        Returns: undefined;
      };
      claim_email_outbox: {
        Args: { p_keys: string[]; p_limit?: number; p_subject?: string };
        Returns: {
          attempts: number;
          created_at: string;
          id: string;
          institution_id: string | null;
          last_error: string | null;
          locale: Database["public"]["Enums"]["locale"];
          next_attempt_at: string;
          provider_message_id: string | null;
          sent_at: string | null;
          status: Database["public"]["Enums"]["email_status"];
          subject_id: string | null;
          template_key: string;
          to_email: string;
          to_user_id: string | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "email_outbox";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      claim_push_outbox: {
        Args: { p_limit?: number; p_subject?: string };
        Returns: {
          attempts: number;
          auth: string;
          badge: number;
          body: string;
          endpoint: string;
          id: string;
          institution_id: string;
          link: string;
          notification_id: string;
          p256dh: string;
          subscription_id: string;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
        }[];
      };
      clean_branding: { Args: { p_branding: Json }; Returns: Json };
      confirm_still_accurate: { Args: { p_token: string }; Returns: boolean };
      confirm_still_accurate_in_app: { Args: { p_inst: string }; Returns: undefined };
      conversation_access: { Args: { p_conv: string }; Returns: string };
      create_group: {
        Args: {
          p_announcements_only?: boolean;
          p_description?: string;
          p_inst: string;
          p_members?: string[];
          p_name: string;
        };
        Returns: {
          added: number;
          id: string;
        }[];
      };
      create_staff_invitation: {
        Args: {
          p_email: string;
          p_inst: string;
          p_role: Database["public"]["Enums"]["member_role"];
        };
        Returns: string;
      };
      decide_access_request: {
        Args: { p_decision: string; p_link_profile?: string; p_reason?: string; p_request: string };
        Returns: string;
      };
      decide_message_report: { Args: { p_action: string; p_report: string }; Returns: undefined };
      delete_event: { Args: { p_event: string }; Returns: undefined };
      delete_message: { Args: { p_message: string }; Returns: undefined };
      delete_my_profile: { Args: { p_inst: string }; Returns: undefined };
      delete_post: { Args: { p_post: string }; Returns: undefined };
      direct_message_people: {
        Args: { p_inst: string; p_limit?: number; p_query?: string };
        Returns: {
          grad_year: number;
          name: string;
          profile_id: string;
          user_id: string;
        }[];
      };
      directory_facets: { Args: { p_inst: string }; Returns: Json };
      directory_profile_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      drop_event_reminder: { Args: { p_event: string; p_user?: string }; Returns: undefined };
      edit_message: { Args: { p_body: string; p_message: string }; Returns: undefined };
      enqueue_email: {
        Args: {
          p_inst: string;
          p_key: Database["public"]["Enums"]["email_template_key"];
          p_subject_id: string;
          p_to_email: string;
          p_to_user: string;
        };
        Returns: string;
      };
      event_attendees: {
        Args: { p_event: string };
        Returns: {
          answer: Database["public"]["Enums"]["rsvp_answer"];
          answered_at: string;
          grad_year: number;
          guests: number;
          name: string;
          note: string;
          user_id: string;
          visible: boolean;
        }[];
      };
      event_counts: {
        Args: { p_events: string[] };
        Returns: {
          declined: number;
          event_id: string;
          going: number;
          guests: number;
          maybe: number;
        }[];
      };
      event_for_change: {
        Args: { p_event: string };
        Returns: {
          audience: Database["public"]["Enums"]["event_audience"];
          audience_years: number[];
          cancel_message: string | null;
          cancelled_at: string | null;
          capacity: number | null;
          created_at: string;
          created_by: string | null;
          description: string;
          edited_after_review: boolean;
          ends_at: string;
          id: string;
          institution_id: string;
          kind: Database["public"]["Enums"]["event_kind"];
          notified_at: string | null;
          online_url: string | null;
          place_address: string | null;
          place_name: string | null;
          published_at: string | null;
          review_reason: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["event_status"];
          submitted_at: string | null;
          ticket_url: string | null;
          title: string;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "events";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      export_my_data: { Args: { p_inst: string }; Returns: Json };
      feature_institutions: { Args: { p_key: string }; Returns: string[] };
      finish_push: {
        Args: {
          p_error?: string;
          p_id: string;
          p_ok: boolean;
          p_retry_at?: string;
          p_status?: number;
        };
        Returns: undefined;
      };
      get_conversation: {
        Args: { p_conv: string };
        Returns: {
          announcements_only: boolean;
          as_staff: boolean;
          blocked: boolean;
          can_send: boolean;
          description: string;
          id: string;
          institution_id: string;
          is_admin: boolean;
          kind: Database["public"]["Enums"]["conversation_kind"];
          member_count: number;
          muted_until: string;
          other_profile_id: string;
          other_user_id: string;
          request_state: Database["public"]["Enums"]["message_request_state"];
          seen_at: string;
          staff_run: boolean;
          title: string;
        }[];
      };
      get_messages: {
        Args: { p_before?: string; p_conv: string; p_limit?: number };
        Returns: {
          body: string;
          created_at: string;
          deleted: boolean;
          edited_at: string;
          id: string;
          mine: boolean;
          sender_id: string;
          sender_name: string;
          sent_as_school: boolean;
          system_event: string;
          system_user_name: string;
        }[];
      };
      grant_staff_invitation: { Args: { p_invitation: string }; Returns: string };
      group_members: {
        Args: { p_conv: string };
        Returns: {
          is_admin: boolean;
          is_me: boolean;
          joined_at: string;
          name: string;
          profile_id: string;
          user_id: string;
        }[];
      };
      has_active_grant: { Args: { p_inst: string }; Returns: boolean };
      has_permission: { Args: { p_inst: string; p_perm: string }; Returns: boolean };
      hash_token: { Args: { p_token: string }; Returns: string };
      hit_rate_limit: {
        Args: { p_key: string; p_max: number; p_window: string };
        Returns: boolean;
      };
      holders_of: { Args: { p_inst: string; p_perm: string }; Returns: string[] };
      in_event_audience: { Args: { p_event: string }; Returns: boolean };
      initiate_contact: {
        Args: { p_channel: Database["public"]["Enums"]["channel_type"]; p_profile: string };
        Returns: string;
      };
      invite_staff: {
        Args: {
          p_email: string;
          p_inst: string;
          p_role: Database["public"]["Enums"]["member_role"];
        };
        Returns: string;
      };
      is_active_alumnus: { Args: { p_inst: string; p_user: string }; Returns: boolean };
      is_event_organizer: { Args: { p_event: string }; Returns: boolean };
      is_event_url: { Args: { p: string }; Returns: boolean };
      is_group_admin: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["conversations"]["Row"],
            Database["public"]["Tables"]["conversations"]["ComputedFields"]
          >;
        };
        Returns: boolean;
      };
      is_https_url: { Args: { p_url: string }; Returns: boolean };
      is_member: { Args: { p_inst: string }; Returns: boolean };
      is_social_links: { Args: { p_links: Json }; Returns: boolean };
      is_system_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      issue_staff_invitation_link: { Args: { p_invitation: string }; Returns: string };
      keep_a_group_admin: { Args: { p_conv: string }; Returns: undefined };
      leave_group: { Args: { p_conv: string }; Returns: undefined };
      list_conversations: {
        Args: { p_box?: string; p_inst: string };
        Returns: {
          id: string;
          kind: Database["public"]["Enums"]["conversation_kind"];
          last_body: string;
          last_message_at: string;
          last_mine: boolean;
          last_system: string;
          member_count: number;
          muted: boolean;
          other_profile_id: string;
          other_user_id: string;
          request_state: Database["public"]["Enums"]["message_request_state"];
          staff_run: boolean;
          title: string;
          unread: number;
        }[];
      };
      list_school_staff: {
        Args: { p_inst: string };
        Returns: {
          email: string;
          joined_at: string;
          name: string;
          role: Database["public"]["Enums"]["member_role"];
          status: Database["public"]["Enums"]["member_status"];
          user_id: string;
        }[];
      };
      log_audit: {
        Args: {
          p_action: string;
          p_inst: string;
          p_metadata?: Json;
          p_target_id: string;
          p_target_type: string;
        };
        Returns: undefined;
      };
      mark_conversation_read: { Args: { p_conv: string }; Returns: undefined };
      mark_notifications_read: { Args: { p_ids?: string[]; p_inst: string }; Returns: number };
      message_contact_of: {
        Args: { p_inst: string; p_user: string };
        Returns: Database["public"]["Enums"]["message_contact"];
      };
      message_notification_text: {
        Args: {
          p_count: number;
          p_locale: Database["public"]["Enums"]["locale"];
          p_name: string;
          p_type: Database["public"]["Enums"]["notification_type"];
          p_where: string;
        };
        Returns: {
          body: string;
          title: string;
        }[];
      };
      message_reach: {
        Args: { p_inst: string; p_profile: string };
        Returns: {
          direct: boolean;
          school: boolean;
          user_id: string;
        }[];
      };
      message_reports_queue: {
        Args: { p_inst: string; p_status?: Database["public"]["Enums"]["message_report_status"] };
        Returns: {
          context: Json;
          conversation_id: string;
          conversation_kind: Database["public"]["Enums"]["conversation_kind"];
          conversation_name: string;
          created_at: string;
          id: string;
          message_id: string;
          reason: string;
          reporter_name: string;
          sender_id: string;
          sender_name: string;
          status: Database["public"]["Enums"]["message_report_status"];
        }[];
      };
      messageable_group_source: {
        Args: { p_event?: string; p_grad_year?: number; p_inst: string };
        Returns: {
          total: number;
          user_ids: string[];
        }[];
      };
      messageable_people: {
        Args: { p_inst: string; p_limit?: number; p_query?: string };
        Returns: {
          grad_year: number;
          name: string;
          profile_id: string;
          user_id: string;
        }[];
      };
      messaging_on: {
        Args: {
          p_inst: string;
          p_kind: Database["public"]["Enums"]["conversation_kind"];
          p_staff_run?: boolean;
        };
        Returns: boolean;
      };
      mint_token: { Args: { p_id: string; p_kind: string }; Returns: string };
      mute_conversation: { Args: { p_conv: string; p_until: string }; Returns: undefined };
      my_blocks: {
        Args: { p_inst: string };
        Returns: {
          blocked_at: string;
          name: string;
          user_id: string;
        }[];
      };
      my_class_summary: {
        Args: { p_inst: string };
        Returns: {
          classmates: number;
          grad_year: number;
          has_reunion: boolean;
        }[];
      };
      my_message_settings: {
        Args: { p_inst: string };
        Returns: {
          chosen: boolean;
          contact: Database["public"]["Enums"]["message_contact"];
          show_seen: boolean;
        }[];
      };
      my_notification_settings: {
        Args: { p_inst: string };
        Returns: {
          email: boolean;
          push: boolean;
          type: Database["public"]["Enums"]["notification_type"];
        }[];
      };
      my_organized_event_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      my_profile_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      my_staff_invitation: {
        Args: { p_inst: string };
        Returns: Database["public"]["Enums"]["member_role"];
      };
      my_staff_invitation_preview: {
        Args: { p_inst: string };
        Returns: {
          email: string;
          expires_at: string;
          invited_at: string;
          inviter_name: string;
          role: Database["public"]["Enums"]["member_role"];
        }[];
      };
      normalize_student_id: { Args: { p_value: string }; Returns: string };
      notification_email_link: {
        Args: { p_token: string; p_type: Database["public"]["Enums"]["notification_type"] };
        Returns: {
          email: boolean;
          institution_id: string;
        }[];
      };
      notification_email_token: { Args: { p_inst: string; p_user: string }; Returns: string };
      notification_has_email: {
        Args: { p_type: Database["public"]["Enums"]["notification_type"] };
        Returns: boolean;
      };
      notification_locale: {
        Args: { p_inst: string; p_user: string };
        Returns: Database["public"]["Enums"]["locale"];
      };
      notification_push_default: {
        Args: { p_type: Database["public"]["Enums"]["notification_type"] };
        Returns: boolean;
      };
      notification_text: {
        Args: {
          p_count?: number;
          p_extra?: string;
          p_locale: Database["public"]["Enums"]["locale"];
          p_name: string;
          p_type: Database["public"]["Enums"]["notification_type"];
        };
        Returns: {
          body: string;
          title: string;
        }[];
      };
      notification_type_of_email: {
        Args: { p_template: string };
        Returns: Database["public"]["Enums"]["notification_type"];
      };
      notify: {
        Args: {
          p_email?: string;
          p_extra?: string;
          p_inst: string;
          p_link: string;
          p_name: string;
          p_subject: string;
          p_type: Database["public"]["Enums"]["notification_type"];
          p_user: string;
          p_visible_at?: string;
        };
        Returns: string;
      };
      notify_grouped: {
        Args: {
          p_count?: number;
          p_inst: string;
          p_link: string;
          p_name: string;
          p_subject: string;
          p_type: Database["public"]["Enums"]["notification_type"];
          p_user: string;
        };
        Returns: string;
      };
      notify_message: {
        Args: {
          p_inst: string;
          p_link: string;
          p_name: string;
          p_subject: string;
          p_type: Database["public"]["Enums"]["notification_type"];
          p_user: string;
          p_where: string;
        };
        Returns: string;
      };
      owns_profile: { Args: { p_profile: string }; Returns: boolean };
      permitted_institutions: { Args: { p_perm: string }; Returns: string[] };
      person_name: { Args: { p_inst: string; p_user: string }; Returns: string };
      platform_add_admin: { Args: { p_email: string }; Returns: string };
      platform_admin_emails: {
        Args: Record<PropertyKey, never>;
        Returns: {
          email: string;
          user_id: string;
        }[];
      };
      platform_appoint_school_admin: { Args: { p_email: string; p_inst: string }; Returns: string };
      platform_create_school: {
        Args: {
          p_branding?: Json;
          p_default_locale?: Database["public"]["Enums"]["locale"];
          p_email_display_name?: string;
          p_name: string;
          p_reply_to?: string;
          p_slug: string;
        };
        Returns: string;
      };
      platform_invite_staff: {
        Args: {
          p_email: string;
          p_inst: string;
          p_role: Database["public"]["Enums"]["member_role"];
        };
        Returns: string;
      };
      platform_open_grant: {
        Args: { p_hours?: number; p_inst: string; p_reason: string };
        Returns: string;
      };
      platform_revoke_grant: { Args: { p_grant: string }; Returns: undefined };
      platform_school_messages: {
        Args: { p_inst: string };
        Returns: {
          alumni_messages_enabled: boolean;
          messages_enabled: boolean;
        }[];
      };
      platform_school_staff: {
        Args: { p_inst: string };
        Returns: {
          email: string;
          joined_at: string;
          name: string;
          role: Database["public"]["Enums"]["member_role"];
          status: Database["public"]["Enums"]["member_status"];
          user_id: string;
        }[];
      };
      platform_school_summaries: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active_grants: number;
          created_at: string;
          id: string;
          members: number;
          name: string;
          open_invitations: number;
          pending_requests: number;
          slug: string;
          staff: number;
          status: string;
        }[];
      };
      platform_set_school_features: { Args: { p_features: Json; p_inst: string }; Returns: Json };
      platform_set_school_status: {
        Args: { p_inst: string; p_reason?: string; p_status: string };
        Returns: undefined;
      };
      profile_contact_types: {
        Args: { p_profile: string };
        Returns: Database["public"]["Enums"]["channel_type"][];
      };
      public_school: { Args: { p_slug: string }; Returns: Json };
      publish_post: {
        Args: { p_notify?: boolean; p_post: string; p_publish_at?: string };
        Returns: number;
      };
      purge_messages: { Args: Record<PropertyKey, never>; Returns: number };
      purge_notifications: { Args: Record<PropertyKey, never>; Returns: number };
      queue_attendee_emails: {
        Args: {
          p_event: Omit<
            Database["public"]["Tables"]["events"]["Row"],
            Database["public"]["Tables"]["events"]["ComputedFields"]
          >;
          p_key: Database["public"]["Enums"]["email_template_key"];
        };
        Returns: number;
      };
      queue_audience_emails: {
        Args: {
          p_event: Omit<
            Database["public"]["Tables"]["events"]["Row"],
            Database["public"]["Tables"]["events"]["ComputedFields"]
          >;
        };
        Returns: number;
      };
      queue_event_email: {
        Args: {
          p_at?: string;
          p_event: Omit<
            Database["public"]["Tables"]["events"]["Row"],
            Database["public"]["Tables"]["events"]["ComputedFields"]
          >;
          p_key: Database["public"]["Enums"]["email_template_key"];
          p_user: string;
        };
        Returns: number;
      };
      queue_event_reminder: {
        Args: {
          p_event: Omit<
            Database["public"]["Tables"]["events"]["Row"],
            Database["public"]["Tables"]["events"]["ComputedFields"]
          >;
          p_user: string;
        };
        Returns: undefined;
      };
      queue_organizer_emails: {
        Args: {
          p_event: Omit<
            Database["public"]["Tables"]["events"]["Row"],
            Database["public"]["Tables"]["events"]["ComputedFields"]
          >;
          p_key: Database["public"]["Enums"]["email_template_key"];
        };
        Returns: number;
      };
      queue_push: { Args: { p_notification: string }; Returns: number };
      record_confirmation: {
        Args: { p_profile: string; p_source: Database["public"]["Enums"]["confirmation_source"] };
        Returns: undefined;
      };
      record_consent: {
        Args: {
          p_document: Database["public"]["Enums"]["consent_document"];
          p_inst: string;
          p_version: string;
        };
        Returns: undefined;
      };
      record_post_click: { Args: { p_post: string }; Returns: string };
      remove_group_member: { Args: { p_conv: string; p_user: string }; Returns: undefined };
      remove_push_subscription: { Args: { p_endpoint?: string; p_id?: string }; Returns: number };
      remove_staff: { Args: { p_inst: string; p_user: string }; Returns: undefined };
      reply_to_info_request: { Args: { p_reply: string; p_request: string }; Returns: undefined };
      report_message: { Args: { p_message: string; p_reason?: string }; Returns: string };
      request_access: {
        Args: {
          p_first_name: string;
          p_grad_year: number;
          p_inst: string;
          p_last_name: string;
          p_maiden_name: string;
          p_note: string;
          p_school_student_id?: string;
        };
        Returns: undefined;
      };
      resolve_email_template: {
        Args: {
          p_inst: string;
          p_key: Database["public"]["Enums"]["email_template_key"];
          p_locale: Database["public"]["Enums"]["locale"];
        };
        Returns: Database["public"]["Enums"]["locale"];
      };
      review_event: {
        Args: { p_approve: boolean; p_event: string; p_notify?: boolean; p_reason?: string };
        Returns: undefined;
      };
      revoke_staff_invitation: { Args: { p_invitation: string }; Returns: undefined };
      roster_matches: {
        Args: {
          p_class_max: number;
          p_class_min: number;
          p_inst: string;
          p_query: string;
          p_state: string;
        };
        Returns: {
          profile_id: string;
          roster_state: string;
        }[];
      };
      rsvp_event: {
        Args: {
          p_answer: Database["public"]["Enums"]["rsvp_answer"];
          p_event: string;
          p_guests?: number;
          p_note?: string;
        };
        Returns: undefined;
      };
      save_email_template: {
        Args: {
          p_body: string;
          p_inst: string;
          p_key: Database["public"]["Enums"]["email_template_key"];
          p_locale: Database["public"]["Enums"]["locale"];
          p_subject: string;
        };
        Returns: undefined;
      };
      save_event: {
        Args: {
          p_audience?: Database["public"]["Enums"]["event_audience"];
          p_capacity?: number;
          p_description?: string;
          p_ends_at?: string;
          p_event?: string;
          p_inst: string;
          p_invitees?: string[];
          p_kind?: Database["public"]["Enums"]["event_kind"];
          p_online_url?: string;
          p_organizers?: string[];
          p_place_address?: string;
          p_place_name?: string;
          p_starts_at?: string;
          p_ticket_url?: string;
          p_title?: string;
          p_years?: number[];
        };
        Returns: string;
      };
      save_my_profile: { Args: { p_inst: string; p_payload: Json }; Returns: string };
      save_post: {
        Args: {
          p_body?: Json;
          p_cover_path?: string;
          p_ends_on?: string;
          p_external_url?: string;
          p_goal_note?: string;
          p_inst: string;
          p_kind?: Database["public"]["Enums"]["post_kind"];
          p_post?: string;
          p_summary?: string;
          p_title?: string;
        };
        Returns: string;
      };
      save_push_subscription: {
        Args: {
          p_auth: string;
          p_endpoint: string;
          p_inst: string;
          p_label?: string;
          p_p256dh: string;
        };
        Returns: string;
      };
      school_config: { Args: { p_inst: string }; Returns: Json };
      school_has_feature: { Args: { p_inst: string; p_key: string }; Returns: boolean };
      school_staff: {
        Args: { p_inst: string };
        Returns: {
          email: string;
          joined_at: string;
          name: string;
          role: Database["public"]["Enums"]["member_role"];
          status: Database["public"]["Enums"]["member_status"];
          user_id: string;
        }[];
      };
      school_today: { Args: Record<PropertyKey, never>; Returns: string };
      search_directory: {
        Args: {
          p_filters?: Json;
          p_inst: string;
          p_limit?: number;
          p_offset?: number;
          p_sort?: string;
        };
        Returns: {
          career_field_en: string;
          career_field_fr: string;
          career_field_key: string;
          city: string;
          country: string;
          employer: string;
          first_name: string;
          grad_year: number;
          id: string;
          job_title: string;
          last_name: string;
          offers: string[];
          preferred_name: string;
          published_at: string;
          schools: string[];
          total_count: number;
        }[];
      };
      send_message: { Args: { p_body: string; p_conv: string }; Returns: string };
      set_group_admin: {
        Args: { p_admin: boolean; p_conv: string; p_user: string };
        Returns: undefined;
      };
      set_message_settings: {
        Args: {
          p_contact?: Database["public"]["Enums"]["message_contact"];
          p_inst: string;
          p_show_seen?: boolean;
        };
        Returns: undefined;
      };
      set_my_locale: {
        Args: { p_locale: Database["public"]["Enums"]["locale"] };
        Returns: undefined;
      };
      set_my_visibility: {
        Args: { p_inst: string; p_visibility: Database["public"]["Enums"]["profile_visibility"] };
        Returns: undefined;
      };
      set_notification_email: {
        Args: {
          p_email: boolean;
          p_inst: string;
          p_type: Database["public"]["Enums"]["notification_type"];
        };
        Returns: undefined;
      };
      set_notification_push: {
        Args: {
          p_inst: string;
          p_push: boolean;
          p_type: Database["public"]["Enums"]["notification_type"];
        };
        Returns: undefined;
      };
      set_profile_status: {
        Args: {
          p_profile: string;
          p_reason?: string;
          p_status: Database["public"]["Enums"]["profile_status"];
        };
        Returns: undefined;
      };
      set_school_messages: {
        Args: { p_alumni: boolean; p_inst: string; p_messages: boolean };
        Returns: undefined;
      };
      set_school_page: { Args: { p_inst: string; p_page: Json }; Returns: undefined };
      staff_invitation_preview: {
        Args: { p_token: string };
        Returns: {
          email: string;
          ended_at: string;
          expires_at: string;
          institution_id: string;
          invited_at: string;
          inviter_name: string;
          role: Database["public"]["Enums"]["member_role"];
          status: string;
        }[];
      };
      staff_inviter_name: { Args: { p_inst: string; p_invited_by: string }; Returns: string };
      start_direct: { Args: { p_inst: string; p_profile: string }; Returns: string };
      start_school_conversation: { Args: { p_alumnus?: string; p_inst: string }; Returns: string };
      stop_notification_email: {
        Args: { p_token: string; p_type: Database["public"]["Enums"]["notification_type"] };
        Returns: boolean;
      };
      submit_event: {
        Args: { p_event: string; p_notify?: boolean };
        Returns: Database["public"]["Enums"]["event_status"];
      };
      unpublish_post: { Args: { p_post: string }; Returns: undefined };
      unread_conversation_count: { Args: { p_inst: string }; Returns: number };
      unread_notification_count: { Args: { p_inst: string }; Returns: number };
      update_group: {
        Args: {
          p_announcements_only?: boolean;
          p_conv: string;
          p_description?: string;
          p_name: string;
        };
        Returns: undefined;
      };
      update_school_settings: { Args: { p_inst: string; p_patch: Json }; Returns: undefined };
      validate_template_text: { Args: { p_body: string; p_subject: string }; Returns: undefined };
      visible_event_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      wants_notification_email: {
        Args: {
          p_inst: string;
          p_type: Database["public"]["Enums"]["notification_type"];
          p_user: string;
        };
        Returns: boolean;
      };
      withdraw_access_request: { Args: { p_request: string }; Returns: undefined };
      withdraw_consent: {
        Args: { p_document: Database["public"]["Enums"]["consent_document"]; p_inst: string };
        Returns: undefined;
      };
      withdraw_rsvp: { Args: { p_event: string }; Returns: undefined };
    };
    Enums: {
      channel_type: "email" | "phone" | "linkedin" | "facebook" | "instagram" | "website";
      confirmation_source: "onboarding" | "alumnus_save" | "alumnus_still_accurate";
      consent_document: "terms" | "privacy_policy" | "directory_publication";
      conversation_kind: "school" | "direct" | "group";
      email_status:
        | "queued"
        | "sending"
        | "sent"
        | "delivered"
        | "bounced"
        | "complained"
        | "failed"
        | "suppressed"
        | "skipped_no_template"
        | "opted_out";
      email_template_key:
        | "access_approved"
        | "access_needs_info"
        | "access_rejected"
        | "welcome"
        | "staff_invitation"
        | "annual_confirmation"
        | "confirmation_reminder_1"
        | "confirmation_reminder_2"
        | "access_received"
        | "access_withdrawn"
        | "membership_suspended"
        | "membership_reactivated"
        | "post_published"
        | "event_published"
        | "event_approved"
        | "event_rejected"
        | "event_rsvp"
        | "event_reminder"
        | "event_changed"
        | "event_cancelled";
      event_audience: "school" | "years" | "invite";
      event_kind: "reunion" | "other";
      event_status: "draft" | "pending" | "published" | "rejected" | "cancelled";
      locale: "en" | "fr";
      member_role: "school_admin" | "reviewer" | "alumni" | "student";
      member_status: "active" | "suspended" | "revoked";
      message_contact: "nobody" | "school" | "alumni";
      message_report_status: "open" | "removed" | "dismissed";
      message_request_state: "none" | "pending" | "accepted" | "declined";
      notification_type:
        | "event_published"
        | "event_changed"
        | "event_cancelled"
        | "event_reminder"
        | "event_reviewed"
        | "event_rsvp"
        | "post_published"
        | "event_pending"
        | "access_received"
        | "message_received"
        | "message_request"
        | "message_report";
      post_kind: "news" | "fundraising";
      post_status: "draft" | "published" | "archived";
      profile_status: "active" | "suspended" | "archived" | "deceased" | "deleted";
      profile_visibility: "hidden" | "members";
      push_status: "queued" | "sending" | "sent" | "failed";
      request_source: "signup" | "import";
      request_status: "pending" | "needs_info" | "approved" | "rejected" | "withdrawn";
      rsvp_answer: "going" | "maybe" | "declined";
      template_status: "draft" | "approved";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      channel_type: ["email", "phone", "linkedin", "facebook", "instagram", "website"],
      confirmation_source: ["onboarding", "alumnus_save", "alumnus_still_accurate"],
      consent_document: ["terms", "privacy_policy", "directory_publication"],
      conversation_kind: ["school", "direct", "group"],
      email_status: [
        "queued",
        "sending",
        "sent",
        "delivered",
        "bounced",
        "complained",
        "failed",
        "suppressed",
        "skipped_no_template",
        "opted_out",
      ],
      email_template_key: [
        "access_approved",
        "access_needs_info",
        "access_rejected",
        "welcome",
        "staff_invitation",
        "annual_confirmation",
        "confirmation_reminder_1",
        "confirmation_reminder_2",
        "access_received",
        "access_withdrawn",
        "membership_suspended",
        "membership_reactivated",
        "post_published",
        "event_published",
        "event_approved",
        "event_rejected",
        "event_rsvp",
        "event_reminder",
        "event_changed",
        "event_cancelled",
      ],
      event_audience: ["school", "years", "invite"],
      event_kind: ["reunion", "other"],
      event_status: ["draft", "pending", "published", "rejected", "cancelled"],
      locale: ["en", "fr"],
      member_role: ["school_admin", "reviewer", "alumni", "student"],
      member_status: ["active", "suspended", "revoked"],
      message_contact: ["nobody", "school", "alumni"],
      message_report_status: ["open", "removed", "dismissed"],
      message_request_state: ["none", "pending", "accepted", "declined"],
      notification_type: [
        "event_published",
        "event_changed",
        "event_cancelled",
        "event_reminder",
        "event_reviewed",
        "event_rsvp",
        "post_published",
        "event_pending",
        "access_received",
        "message_received",
        "message_request",
        "message_report",
      ],
      post_kind: ["news", "fundraising"],
      post_status: ["draft", "published", "archived"],
      profile_status: ["active", "suspended", "archived", "deceased", "deleted"],
      profile_visibility: ["hidden", "members"],
      push_status: ["queued", "sending", "sent", "failed"],
      request_source: ["signup", "import"],
      request_status: ["pending", "needs_info", "approved", "rejected", "withdrawn"],
      rsvp_answer: ["going", "maybe", "declined"],
      template_status: ["draft", "approved"],
    },
  },
} as const;
