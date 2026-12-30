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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          is_public: boolean
          key: string
          updated_at: string
          value: Json
        }
        ComputedFields: never
        Insert: {
          is_public?: boolean
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          is_public?: boolean
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          admin_id: string
          after: Json | null
          before: Json | null
          created_at: string
          id: number
          reason: string | null
          target: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id: string
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: never
          reason?: string | null
          target?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: never
          reason?: string | null
          target?: string | null
        }
        Relationships: []
      }
      auth_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          purpose: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at: string
          purpose: string
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          purpose?: string
          user_id?: string
        }
        Relationships: []
      }
      device_accounts: {
        Row: {
          created_at: string
          device_id: string
          granted_free: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          granted_free?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string
          granted_free?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_accounts_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      devices: {
        Row: {
          cookie_hash: string | null
          created_at: string
          id: string
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          cookie_hash?: string | null
          created_at?: string
          id?: string
          visitor_id?: string | null
        }
        Update: {
          cookie_hash?: string | null
          created_at?: string
          id?: string
          visitor_id?: string | null
        }
        Relationships: []
      }
      invoice_claims: {
        Row: {
          claim_hash: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claim_hash: string
          created_at?: string
          user_id: string
        }
        Update: {
          claim_hash?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      invoices: {
        Row: {
          added_at: string
          amount_before_vat: number | null
          buyer_name: string
          buyer_tax_code: string | null
          created_at: string
          id: string
          is_manual: boolean
          issued_on: string | null
          normalized_number: string | null
          note: string | null
          number: string
          period: string
          seller_tax_code: string
          serial: string
          source_file: string
          source_pages: number[] | null
          total_amount: number
          updated_at: string
          user_id: string
          vat_amount: number | null
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          amount_before_vat?: number | null
          buyer_name?: string
          buyer_tax_code?: string | null
          created_at?: string
          id?: string
          is_manual?: boolean
          issued_on?: string | null
          normalized_number?: never
          note?: string | null
          number: string
          period: string
          seller_tax_code?: string
          serial?: string
          source_file?: string
          source_pages?: number[] | null
          total_amount: number
          updated_at?: string
          user_id: string
          vat_amount?: number | null
        }
        Update: {
          added_at?: string
          amount_before_vat?: number | null
          buyer_name?: string
          buyer_tax_code?: string | null
          created_at?: string
          id?: string
          is_manual?: boolean
          issued_on?: string | null
          normalized_number?: never
          note?: string | null
          number?: string
          period?: string
          seller_tax_code?: string
          serial?: string
          source_file?: string
          source_pages?: number[] | null
          total_amount?: number
          updated_at?: string
          user_id?: string
          vat_amount?: number | null
        }
        Relationships: []
      }
      payment_events: {
        Row: {
          amount: number
          order_code: number | null
          received_at: string
          reference: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          order_code?: number | null
          received_at?: string
          reference: string
        }
        Update: {
          amount?: number
          order_code?: number | null
          received_at?: string
          reference?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_order_code_fkey"
            columns: ["order_code"]
            isOneToOne: false
            referencedRelation: "payment_orders"
            referencedColumns: ["order_code"]
          },
        ]
      }
      payment_orders: {
        Row: {
          admin_note: string | null
          amount: number
          checkout_url: string | null
          created_at: string
          cycle: string
          discount_amount: number
          expires_at: string
          list_amount: number | null
          order_code: number
          paid_at: string | null
          payment_link_id: string | null
          promotion_id: string | null
          promotion_reserved: boolean
          qr_code: string | null
          refunded_amount: number
          refunded_at: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount: number
          checkout_url?: string | null
          created_at?: string
          cycle: string
          discount_amount?: number
          expires_at: string
          list_amount?: number | null
          order_code?: never
          paid_at?: string | null
          payment_link_id?: string | null
          promotion_id?: string | null
          promotion_reserved?: boolean
          qr_code?: string | null
          refunded_amount?: number
          refunded_at?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          admin_note?: string | null
          amount?: number
          checkout_url?: string | null
          created_at?: string
          cycle?: string
          discount_amount?: number
          expires_at?: string
          list_amount?: number | null
          order_code?: never
          paid_at?: string | null
          payment_link_id?: string | null
          promotion_id?: string | null
          promotion_reserved?: boolean
          qr_code?: string | null
          refunded_amount?: number
          refunded_at?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      plans: {
        Row: {
          code: string
          features: Json
          history_months: number | null
          invoice_limit: number | null
          name: string
          reconcile_limit: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          features?: Json
          history_months?: number | null
          invoice_limit?: number | null
          name: string
          reconcile_limit?: number | null
          updated_at?: string
        }
        Update: {
          code?: string
          features?: Json
          history_months?: number | null
          invoice_limit?: number | null
          name?: string
          reconcile_limit?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      prices: {
        Row: {
          active_from: string
          amount: number
          created_at: string
          cycle: string
          id: string
          plan_code: string
        }
        ComputedFields: never
        Insert: {
          active_from?: string
          amount: number
          created_at?: string
          cycle: string
          id?: string
          plan_code: string
        }
        Update: {
          active_from?: string
          amount?: number
          created_at?: string
          cycle?: string
          id?: string
          plan_code?: string
        }
        Relationships: []
      }
      promotions: {
        Row: {
          code: string | null
          created_at: string
          cycles: string[]
          enabled: boolean
          ends_at: string
          id: string
          kind: string
          max_uses: number | null
          name: string
          per_user: number
          starts_at: string
          updated_at: string
          used: number
          value: number
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          cycles: string[]
          enabled?: boolean
          ends_at: string
          id?: string
          kind: string
          max_uses?: number | null
          name: string
          per_user?: number
          starts_at: string
          updated_at?: string
          used?: number
          value: number
        }
        Update: {
          code?: string | null
          created_at?: string
          cycles?: string[]
          enabled?: boolean
          ends_at?: string
          id?: string
          kind?: string
          max_uses?: number | null
          name?: string
          per_user?: number
          starts_at?: string
          updated_at?: string
          used?: number
          value?: number
        }
        Relationships: []
      }
      private_server_secrets: {
        Row: {
          key: string
          secret_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          key: string
          secret_hash: string
          updated_at?: string
        }
        Update: {
          key?: string
          secret_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          check_amount: boolean
          compare_basis: string
          consented_at: string | null
          created_at: string
          id: string
          is_admin: boolean
          last_active_at: string | null
          last_backup_at: string | null
          lock_reason: string | null
          locked_at: string | null
          owner_column: string
          owner_names: string[]
          recovery_hash: string
          terms_version: string | null
          tolerance: number
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          check_amount?: boolean
          compare_basis?: string
          consented_at?: string | null
          created_at?: string
          id: string
          is_admin?: boolean
          last_active_at?: string | null
          last_backup_at?: string | null
          lock_reason?: string | null
          locked_at?: string | null
          owner_column?: string
          owner_names?: string[]
          recovery_hash?: string
          terms_version?: string | null
          tolerance?: number
          updated_at?: string
          username: string
        }
        Update: {
          check_amount?: boolean
          compare_basis?: string
          consented_at?: string | null
          created_at?: string
          id?: string
          is_admin?: boolean
          last_active_at?: string | null
          last_backup_at?: string | null
          lock_reason?: string | null
          locked_at?: string | null
          owner_column?: string
          owner_names?: string[]
          recovery_hash?: string
          terms_version?: string | null
          tolerance?: number
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          bucket: string
          count: number
          reset_at: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          count?: number
          reset_at: string
        }
        Update: {
          bucket?: string
          count?: number
          reset_at?: string
        }
        Relationships: []
      }
      reconciliation_items: {
        Row: {
          amount_diff: number | null
          duplicate_excel_rows: Json | null
          excel_amount: number | null
          excel_buyer: string | null
          excel_owner: string | null
          excel_row: number | null
          id: string
          invoice_id: string | null
          invoice_number: string | null
          normalized_invoice_no: string | null
          note: string | null
          pdf_amount: number | null
          reason: string | null
          reconciliation_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_diff?: number | null
          duplicate_excel_rows?: Json | null
          excel_amount?: number | null
          excel_buyer?: string | null
          excel_owner?: string | null
          excel_row?: number | null
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          normalized_invoice_no?: string | null
          note?: string | null
          pdf_amount?: number | null
          reason?: string | null
          reconciliation_id: string
          status: string
          user_id: string
        }
        Update: {
          amount_diff?: number | null
          duplicate_excel_rows?: Json | null
          excel_amount?: number | null
          excel_buyer?: string | null
          excel_owner?: string | null
          excel_row?: number | null
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          normalized_invoice_no?: string | null
          note?: string | null
          pdf_amount?: number | null
          reason?: string | null
          reconciliation_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconciliation_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliation_items_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "reconciliations"
            referencedColumns: ["id"]
          },
        ]
      }
      reconciliations: {
        Row: {
          created_at: string
          file_hash: string
          file_name: string
          id: string
          period: string
          settings: NonNullable<Json>
          sheet_name: string
          totals: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_hash: string
          file_name: string
          id?: string
          period: string
          settings?: NonNullable<Json>
          sheet_name: string
          totals?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_hash?: string
          file_name?: string
          id?: string
          period?: string
          settings?: NonNullable<Json>
          sheet_name?: string
          totals?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      recovery_emails: {
        Row: {
          created_at: string
          email: string
          updated_at: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          updated_at?: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          updated_at?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string
          ends_at: string
          features_snapshot: Json | null
          id: string
          order_code: number | null
          starts_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          features_snapshot?: Json | null
          id?: string
          order_code?: number | null
          starts_at: string
          user_id: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          features_snapshot?: Json | null
          id?: string
          order_code?: number | null
          starts_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_order_code_fkey"
            columns: ["order_code"]
            isOneToOne: true
            referencedRelation: "payment_orders"
            referencedColumns: ["order_code"]
          },
        ]
      }
      ticket_messages: {
        Row: {
          body: string
          created_at: string
          from_admin: boolean
          id: string
          internal: boolean
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          from_admin?: boolean
          id?: string
          internal?: boolean
          ticket_id: string
        }
        Update: {
          body?: string
          created_at?: string
          from_admin?: boolean
          id?: string
          internal?: boolean
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          acknowledged_at: string | null
          category: string
          created_at: string
          due_at: string | null
          id: string
          lookup_hash: string | null
          privacy_action: string | null
          status: string
          subject: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          category: string
          created_at?: string
          due_at?: string | null
          id?: string
          lookup_hash?: string | null
          privacy_action?: string | null
          status?: string
          subject: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          acknowledged_at?: string | null
          category?: string
          created_at?: string
          due_at?: string | null
          id?: string
          lookup_hash?: string | null
          privacy_action?: string | null
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      usage_counters: {
        Row: {
          bonus_invoices: number
          bonus_reconciliations: number
          free_granted: boolean
          invoices_used: number
          reconciliations_used: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bonus_invoices?: number
          bonus_reconciliations?: number
          free_granted?: boolean
          invoices_used?: number
          reconciliations_used?: number
          user_id: string
        }
        Update: {
          bonus_invoices?: number
          bonus_reconciliations?: number
          free_granted?: boolean
          invoices_used?: number
          reconciliations_used?: number
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_order: { Args: { p_order_code: number }; Returns: string }
      admin_add_admin: {
        Args: { p_reason: string; p_username: string }
        Returns: Json
      }
      admin_cancel_scheduled_price: {
        Args: { p_price_id: string; p_reason: string }
        Returns: boolean
      }
      admin_get_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_get_plans_and_prices: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_get_security_overview: {
        Args: {
          p_page?: number
          p_page_size?: number
          p_search?: string
          p_tab?: string
        }
        Returns: Json
      }
      admin_get_settings_and_admins: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_grant_bonus: {
        Args: {
          p_add_invoices: number
          p_add_reconciliations: number
          p_reason: string
          p_user_id: string
        }
        Returns: Json
      }
      admin_grant_free_slot: { Args: { p_username: string }; Returns: string }
      admin_grant_pro: {
        Args: { p_days: number; p_reason: string; p_user_id: string }
        Returns: string
      }
      admin_list_audit_logs: {
        Args: {
          p_action?: string
          p_page?: number
          p_page_size?: number
          p_search?: string
        }
        Returns: Json
      }
      admin_list_audit_logs_v2: {
        Args: {
          p_action?: string
          p_admin_username?: string
          p_page?: number
          p_page_size?: number
          p_search?: string
        }
        Returns: Json
      }
      admin_list_cms_documents: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_list_orders: {
        Args: {
          p_cycle?: string
          p_page?: number
          p_page_size?: number
          p_search?: string
          p_status?: string
        }
        Returns: Json
      }
      admin_list_promotions: {
        Args: {
          p_page?: number
          p_page_size?: number
          p_search?: string
          p_state?: string
        }
        Returns: Json
      }
      admin_list_promotion_usages: {
        Args: {
          p_page?: number
          p_page_size?: number
          p_promotion_id: string
          p_status?: string
        }
        Returns: Json
      }
      admin_list_tickets: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_list_tickets_paginated: {
        Args: {
          p_category?: string
          p_page?: number
          p_page_size?: number
          p_search?: string
          p_sla?: string
          p_status?: string
        }
        Returns: Json
      }
      admin_list_users: {
        Args: {
          p_filter?: string
          p_page?: number
          p_page_size?: number
          p_plan?: string
          p_search?: string
        }
        Returns: Json
      }
      admin_preview_limit_impact: {
        Args: {
          p_invoice_limit: number | null
          p_plan_code: string
          p_reconcile_limit: number | null
        }
        Returns: Json
      }
      admin_publish_cms_document: {
        Args: { p_doc_id: string; p_reason: string }
        Returns: Json
      }
      admin_remove_admin: {
        Args: { p_reason: string; p_user_id: string }
        Returns: boolean
      }
      admin_remove_invoice_claim: {
        Args: { p_claim_hash: string; p_reason: string }
        Returns: boolean
      }
      admin_reply_ticket: {
        Args: {
          p_body: string
          p_internal: boolean
          p_next_status?: string
          p_ticket_id: string
        }
        Returns: boolean
      }
      admin_resolve_order: {
        Args: {
          p_action: string
          p_order_code: number
          p_reason: string
          p_refund_amount?: number | null
        }
        Returns: Json
      }
      admin_save_cms_draft: {
        Args: {
          p_content: Json
          p_reason: string
          p_slug: string
          p_title: string
          p_version: string
        }
        Returns: Json
      }
      admin_schedule_price: {
        Args: {
          p_active_from: string
          p_amount: number
          p_cycle: string
          p_plan_code: string
          p_reason: string
        }
        Returns: Json
      }
      admin_set_free_slot: {
        Args: { p_granted: boolean; p_reason: string; p_user_id: string }
        Returns: boolean
      }
      admin_toggle_promotion: {
        Args: { p_enabled: boolean; p_id: string; p_reason: string }
        Returns: boolean
      }
      admin_toggle_user_lock: {
        Args: { p_locked: boolean; p_reason: string; p_user_id: string }
        Returns: boolean
      }
      admin_update_plan: {
        Args: {
          p_code: string
          p_features: Json
          p_history_months: number | null
          p_invoice_limit: number | null
          p_name: string
          p_reason: string
          p_reconcile_limit: number | null
        }
        Returns: Json
      }
      admin_update_settings: {
        Args: { p_entries: Json; p_reason: string }
        Returns: Json
      }
      admin_update_ticket_status: {
        Args: { p_status: string; p_ticket_id: string }
        Returns: boolean
      }
      admin_upsert_promotion: {
        Args: {
          p_code: string | null
          p_cycles: string[]
          p_enabled: boolean
          p_ends_at: string
          p_id: string | null
          p_kind: string
          p_max_uses: number | null
          p_name: string
          p_per_user: number
          p_reason: string
          p_starts_at: string
          p_value: number
        }
        Returns: Json
      }
      attach_my_payment_order_link: {
        Args: {
          p_checkout_url: string
          p_order_code: number
          p_payment_link_id: string
          p_qr_code: string
        }
        Returns: undefined
      }
      cancel_my_payment_order: {
        Args: { p_order_code: number }
        Returns: undefined
      }
      check_username_available: {
        Args: { p_username: string }
        Returns: boolean
      }
      compute_invoice_claim_hash: {
        Args: { p_number: string; p_seller_tax_code: string; p_serial: string }
        Returns: string
      }
      confirm_password_reset_by_username: {
        Args: {
          p_code: string
          p_new_password: string
          p_server_secret: string
          p_username: string
        }
        Returns: {
          attempts_left: number
          status: string
        }[]
      }
      consume_rate_limit: {
        Args: { p_bucket: string; p_limit: number; p_window_seconds: number }
        Returns: {
          allowed: boolean
          remaining: number
          reset_at: string
        }[]
      }
      create_invoices: { Args: { p_rows: Json }; Returns: number }
      create_my_ticket: {
        Args: {
          p_body: string
          p_category: string
          p_due_at: string
          p_privacy_action: string
          p_subject: string
        }
        Returns: string
      }
      create_or_reuse_my_payment_order: {
        Args: { p_cycle: string; p_promo_code?: string | null }
        Returns: {
          amount: number
          discount_amount: number
          expires_at: string
          list_amount: number
          order_code: number
          promotion_id: string | null
          reused: boolean
          status: string
        }[]
      }
      create_public_ticket: {
        Args: {
          p_body: string
          p_category: string
          p_due_at: string
          p_lookup_hash: string
          p_privacy_action: string
          p_subject: string
        }
        Returns: string
      }
      delete_my_account_data: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      expire_my_payment_order: {
        Args: { p_order_code: number }
        Returns: undefined
      }
      get_my_effective_features: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_recovery_email: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          verified_at: string
        }[]
      }
      get_public_runtime_config: { Args: Record<PropertyKey, never>; Returns: Json }
      get_published_cms_document: { Args: { p_slug: string }; Returns: Json }
      get_runtime_rate_config: { Args: Record<PropertyKey, never>; Returns: Json }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_my_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_pro: { Args: Record<PropertyKey, never>; Returns: boolean }
      quote_pro_price: {
        Args: { p_cycle: string; p_promo_code?: string | null }
        Returns: Json
      }
      record_security_event: {
        Args: { p_actor_ref?: string; p_event_type: string; p_meta?: Json }
        Returns: undefined
      }
      issue_my_verify_email_code: {
        Args: { p_code_sha256: string; p_expires_at: string }
        Returns: {
          already_verified: boolean
          email: string
          username: string
        }[]
      }
      issue_password_reset_code_by_username: {
        Args: {
          p_code: string
          p_expires_at: string
          p_server_secret: string
          p_username: string
        }
        Returns: {
          email: string
          user_id: string
          username: string
        }[]
      }
      lookup_public_ticket: { Args: { p_lookup_hash: string }; Returns: Json }
      normalize_invoice_no: { Args: { p_raw: string }; Returns: string }
      process_payos_webhook: {
        Args: {
          p_checksum_key: string
          p_order_code: number
          p_paid_amount: number
          p_reference: string
        }
        Returns: string
      }
      register_device: {
        Args: {
          p_cookie_hash: string
          p_user_id: string
          p_visitor_id?: string
        }
        Returns: boolean
      }
      register_my_device: {
        Args: { p_cookie_hash: string; p_visitor_id?: string }
        Returns: boolean
      }
      reply_my_ticket: {
        Args: { p_body: string; p_ticket_id: string }
        Returns: string
      }
      reply_public_ticket: {
        Args: { p_body: string; p_lookup_hash: string }
        Returns: string
      }
      save_reconciliation: {
        Args: {
          p_file_hash: string
          p_file_name: string
          p_items: Json
          p_period: string
          p_settings: Json
          p_sheet_name: string
          p_totals: Json
        }
        Returns: string
      }
      upsert_my_recovery_email: {
        Args: { p_code_sha256: string; p_email: string; p_expires_at: string }
        Returns: undefined
      }
      verify_my_recovery_email_code: {
        Args: { p_code: string }
        Returns: {
          attempts_left: number
          status: string
        }[]
      }
      verify_password_reset_code_by_username: {
        Args: { p_code: string; p_server_secret: string; p_username: string }
        Returns: {
          attempts_left: number
          status: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
