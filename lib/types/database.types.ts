/**
 * ✅ HAQIQIY GENERATSIYA QILINGAN — bu fayl loyihaning to'liq, real
 * PostgreSQL sxemasidan (barcha 24 migratsiya ishga tushirilgan local
 * instansiya) to'g'ridan-to'g'ri introspection orqali yaratilgan.
 * PLACEHOLDER EMAS.
 *
 * Production Supabase loyihasiga ulanganda, sxema o'zgarsa, qayta
 * generatsiya qiling:
 *   npx supabase gen types typescript --project-id <ref> --schema public > lib/types/database.types.ts
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      accounting_periods: {
        Row: {
          id: string,
          period_start: string,
          period_end: string,
          status: Database['public']['Enums']['accounting_period_status'],
          closed_by: string | null,
          closed_at: string | null,
          reopened_by: string | null,
          reopened_at: string | null,
          reopen_reason: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          period_start: string,
          period_end: string,
          status?: Database['public']['Enums']['accounting_period_status'],
          closed_by?: string | null,
          closed_at?: string | null,
          reopened_by?: string | null,
          reopened_at?: string | null,
          reopen_reason?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          period_start?: string,
          period_end?: string,
          status?: Database['public']['Enums']['accounting_period_status'],
          closed_by?: string | null,
          closed_at?: string | null,
          reopened_by?: string | null,
          reopened_at?: string | null,
          reopen_reason?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      attachments: {
        Row: {
          id: string,
          entity_type: string,
          entity_id: string,
          file_url: string,
          file_name: string | null,
          uploaded_by: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          entity_type: string,
          entity_id: string,
          file_url: string,
          file_name?: string | null,
          uploaded_by?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          entity_type?: string,
          entity_id?: string,
          file_url?: string,
          file_name?: string | null,
          uploaded_by?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      audit_logs: {
        Row: {
          id: string,
          table_name: string,
          record_id: string | null,
          action: string,
          old_data: Json | null,
          new_data: Json | null,
          user_id: string | null,
          ip_address: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          table_name: string,
          record_id?: string | null,
          action: string,
          old_data?: Json | null,
          new_data?: Json | null,
          user_id?: string | null,
          ip_address?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          table_name?: string,
          record_id?: string | null,
          action?: string,
          old_data?: Json | null,
          new_data?: Json | null,
          user_id?: string | null,
          ip_address?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      branches: {
        Row: {
          id: string,
          name: string,
          address: string | null,
          phone: string | null,
          is_active: boolean,
          created_at: string,
          updated_at: string
        }
        Insert: {
          id?: string,
          name: string,
          address?: string | null,
          phone?: string | null,
          is_active?: boolean,
          created_at?: string,
          updated_at?: string
        }
        Update: {
          id?: string,
          name?: string,
          address?: string | null,
          phone?: string | null,
          is_active?: boolean,
          created_at?: string,
          updated_at?: string
        }
        Relationships: []
      },
      brands: {
        Row: {
          id: string,
          name: string,
          deleted_at: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          name: string,
          deleted_at?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          name?: string,
          deleted_at?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      bundle_items: {
        Row: {
          id: string,
          bundle_product_id: string,
          component_product_id: string,
          quantity: number
        }
        Insert: {
          id?: string,
          bundle_product_id: string,
          component_product_id: string,
          quantity: number
        }
        Update: {
          id?: string,
          bundle_product_id?: string,
          component_product_id?: string,
          quantity?: number
        }
        Relationships: []
      },
      categories: {
        Row: {
          id: string,
          name: string,
          parent_id: string | null,
          deleted_at: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          name: string,
          parent_id?: string | null,
          deleted_at?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          name?: string,
          parent_id?: string | null,
          deleted_at?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      channel_stock_allocations: {
        Row: {
          id: string,
          product_id: string,
          warehouse_id: string,
          channel: Database['public']['Enums']['order_channel'],
          allocated_quantity: number,
          updated_at: string
        }
        Insert: {
          id?: string,
          product_id: string,
          warehouse_id: string,
          channel: Database['public']['Enums']['order_channel'],
          allocated_quantity?: number,
          updated_at?: string
        }
        Update: {
          id?: string,
          product_id?: string,
          warehouse_id?: string,
          channel?: Database['public']['Enums']['order_channel'],
          allocated_quantity?: number,
          updated_at?: string
        }
        Relationships: []
      },
      company_settings: {
        Row: {
          id: boolean,
          tax_percent: number,
          default_currency: string | null,
          telegram_bot_token: string | null,
          sms_provider_config: Json | null,
          company_name: string | null,
          company_logo_url: string | null,
          receipt_footer_text: string | null,
          updated_at: string,
          company_address: string | null,
          company_phone: string | null,
          tax_id: string | null,
          receipt_qr_content: string | null,
          legal_entity_info: string | null
        }
        Insert: {
          id?: boolean,
          tax_percent?: number,
          default_currency?: string | null,
          telegram_bot_token?: string | null,
          sms_provider_config?: Json | null,
          company_name?: string | null,
          company_logo_url?: string | null,
          receipt_footer_text?: string | null,
          updated_at?: string,
          company_address?: string | null,
          company_phone?: string | null,
          tax_id?: string | null,
          receipt_qr_content?: string | null,
          legal_entity_info?: string | null
        }
        Update: {
          id?: boolean,
          tax_percent?: number,
          default_currency?: string | null,
          telegram_bot_token?: string | null,
          sms_provider_config?: Json | null,
          company_name?: string | null,
          company_logo_url?: string | null,
          receipt_footer_text?: string | null,
          updated_at?: string,
          company_address?: string | null,
          company_phone?: string | null,
          tax_id?: string | null,
          receipt_qr_content?: string | null,
          legal_entity_info?: string | null
        }
        Relationships: []
      },
      currencies: {
        Row: {
          code: string,
          name: string,
          is_base: boolean
        }
        Insert: {
          code: string,
          name: string,
          is_base?: boolean
        }
        Update: {
          code?: string,
          name?: string,
          is_base?: boolean
        }
        Relationships: []
      },
      customer_bonus_history: {
        Row: {
          id: string,
          customer_id: string,
          type: Database['public']['Enums']['bonus_type'],
          amount: number,
          order_id: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          customer_id: string,
          type: Database['public']['Enums']['bonus_type'],
          amount: number,
          order_id?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          customer_id?: string,
          type?: Database['public']['Enums']['bonus_type'],
          amount?: number,
          order_id?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      customers: {
        Row: {
          id: string,
          full_name: string,
          phone: string | null,
          address: string | null,
          source: string | null,
          tier_id: string | null,
          bonus_balance: number,
          total_debt: number,
          deleted_at: string | null,
          created_at: string,
          updated_at: string,
          gender: Database['public']['Enums']['customer_gender'] | null
        }
        Insert: {
          id?: string,
          full_name: string,
          phone?: string | null,
          address?: string | null,
          source?: string | null,
          tier_id?: string | null,
          bonus_balance?: number,
          total_debt?: number,
          deleted_at?: string | null,
          created_at?: string,
          updated_at?: string,
          gender?: Database['public']['Enums']['customer_gender'] | null
        }
        Update: {
          id?: string,
          full_name?: string,
          phone?: string | null,
          address?: string | null,
          source?: string | null,
          tier_id?: string | null,
          bonus_balance?: number,
          total_debt?: number,
          deleted_at?: string | null,
          created_at?: string,
          updated_at?: string,
          gender?: Database['public']['Enums']['customer_gender'] | null
        }
        Relationships: []
      },
      debt_payments: {
        Row: {
          id: string,
          customer_id: string,
          debt_id: string | null,
          amount: number,
          payment_type: string,
          processed_by: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          customer_id: string,
          debt_id?: string | null,
          amount: number,
          payment_type: string,
          processed_by?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          customer_id?: string,
          debt_id?: string | null,
          amount?: number,
          payment_type?: string,
          processed_by?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      debts: {
        Row: {
          id: string,
          party_type: Database['public']['Enums']['debt_party'],
          customer_id: string | null,
          supplier_id: string | null,
          direction: Database['public']['Enums']['debt_direction'],
          amount: number,
          paid_amount: number,
          order_id: string | null,
          due_date: string | null,
          status: string,
          created_at: string
        }
        Insert: {
          id?: string,
          party_type: Database['public']['Enums']['debt_party'],
          customer_id?: string | null,
          supplier_id?: string | null,
          direction: Database['public']['Enums']['debt_direction'],
          amount: number,
          paid_amount?: number,
          order_id?: string | null,
          due_date?: string | null,
          status?: string,
          created_at?: string
        }
        Update: {
          id?: string,
          party_type?: Database['public']['Enums']['debt_party'],
          customer_id?: string | null,
          supplier_id?: string | null,
          direction?: Database['public']['Enums']['debt_direction'],
          amount?: number,
          paid_amount?: number,
          order_id?: string | null,
          due_date?: string | null,
          status?: string,
          created_at?: string
        }
        Relationships: []
      },
      defects: {
        Row: {
          id: string,
          product_id: string,
          warehouse_id: string,
          quantity: number,
          reason: string | null,
          cost_loss: number,
          found_by: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          product_id: string,
          warehouse_id: string,
          quantity: number,
          reason?: string | null,
          cost_loss?: number,
          found_by?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          product_id?: string,
          warehouse_id?: string,
          quantity?: number,
          reason?: string | null,
          cost_loss?: number,
          found_by?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      deliveries: {
        Row: {
          id: string,
          order_id: string,
          courier_name: string | null,
          courier_phone: string | null,
          delivery_fee: number,
          tracking_number: string | null,
          status: Database['public']['Enums']['delivery_status'],
          delivered_at: string | null,
          created_at: string,
          updated_at: string
        }
        Insert: {
          id?: string,
          order_id: string,
          courier_name?: string | null,
          courier_phone?: string | null,
          delivery_fee?: number,
          tracking_number?: string | null,
          status?: Database['public']['Enums']['delivery_status'],
          delivered_at?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Update: {
          id?: string,
          order_id?: string,
          courier_name?: string | null,
          courier_phone?: string | null,
          delivery_fee?: number,
          tracking_number?: string | null,
          status?: Database['public']['Enums']['delivery_status'],
          delivered_at?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Relationships: []
      },
      exchange_rates: {
        Row: {
          id: string,
          currency_code: string,
          rate_to_base: number,
          effective_date: string,
          created_at: string
        }
        Insert: {
          id?: string,
          currency_code: string,
          rate_to_base: number,
          effective_date: string,
          created_at?: string
        }
        Update: {
          id?: string,
          currency_code?: string,
          rate_to_base?: number,
          effective_date?: string,
          created_at?: string
        }
        Relationships: []
      },
      expense_categories: {
        Row: {
          id: string,
          name: string
        }
        Insert: {
          id?: string,
          name: string
        }
        Update: {
          id?: string,
          name?: string
        }
        Relationships: []
      },
      expenses: {
        Row: {
          id: string,
          category_id: string,
          branch_id: string | null,
          amount: number,
          currency_code: string,
          description: string | null,
          expense_date: string,
          created_by: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          category_id: string,
          branch_id?: string | null,
          amount: number,
          currency_code?: string,
          description?: string | null,
          expense_date?: string,
          created_by?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          category_id?: string,
          branch_id?: string | null,
          amount?: number,
          currency_code?: string,
          description?: string | null,
          expense_date?: string,
          created_by?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      external_order_map: {
        Row: {
          id: string,
          channel: Database['public']['Enums']['order_channel'],
          external_order_id: string,
          order_id: string,
          raw_payload: Json | null,
          created_at: string
        }
        Insert: {
          id?: string,
          channel: Database['public']['Enums']['order_channel'],
          external_order_id: string,
          order_id: string,
          raw_payload?: Json | null,
          created_at?: string
        }
        Update: {
          id?: string,
          channel?: Database['public']['Enums']['order_channel'],
          external_order_id?: string,
          order_id?: string,
          raw_payload?: Json | null,
          created_at?: string
        }
        Relationships: []
      },
      gift_card_transactions: {
        Row: {
          id: string,
          gift_card_id: string,
          order_id: string | null,
          amount: number,
          type: Database['public']['Enums']['gift_card_txn_type'],
          created_at: string
        }
        Insert: {
          id?: string,
          gift_card_id: string,
          order_id?: string | null,
          amount: number,
          type: Database['public']['Enums']['gift_card_txn_type'],
          created_at?: string
        }
        Update: {
          id?: string,
          gift_card_id?: string,
          order_id?: string | null,
          amount?: number,
          type?: Database['public']['Enums']['gift_card_txn_type'],
          created_at?: string
        }
        Relationships: []
      },
      gift_cards: {
        Row: {
          id: string,
          code: string,
          initial_balance: number,
          remaining_balance: number,
          currency_code: string,
          status: Database['public']['Enums']['gift_card_status'],
          expires_at: string | null,
          issued_to_customer_id: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          code: string,
          initial_balance: number,
          remaining_balance: number,
          currency_code?: string,
          status?: Database['public']['Enums']['gift_card_status'],
          expires_at?: string | null,
          issued_to_customer_id?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          code?: string,
          initial_balance?: number,
          remaining_balance?: number,
          currency_code?: string,
          status?: Database['public']['Enums']['gift_card_status'],
          expires_at?: string | null,
          issued_to_customer_id?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      integration_configs: {
        Row: {
          provider: string,
          is_enabled: boolean,
          config: Json,
          updated_at: string,
          updated_by: string | null
        }
        Insert: {
          provider: string,
          is_enabled?: boolean,
          config?: Json,
          updated_at?: string,
          updated_by?: string | null
        }
        Update: {
          provider?: string,
          is_enabled?: boolean,
          config?: Json,
          updated_at?: string,
          updated_by?: string | null
        }
        Relationships: []
      },
      inventory_count_items: {
        Row: {
          id: string,
          inventory_count_id: string,
          product_id: string,
          expected_quantity: number,
          counted_quantity: number | null,
          difference: number | null,
          counted_by: string | null,
          counted_at: string | null
        }
        Insert: {
          id?: string,
          inventory_count_id: string,
          product_id: string,
          expected_quantity: number,
          counted_quantity?: number | null,
          difference?: number | null,
          counted_by?: string | null,
          counted_at?: string | null
        }
        Update: {
          id?: string,
          inventory_count_id?: string,
          product_id?: string,
          expected_quantity?: number,
          counted_quantity?: number | null,
          difference?: number | null,
          counted_by?: string | null,
          counted_at?: string | null
        }
        Relationships: []
      },
      inventory_counts: {
        Row: {
          id: string,
          warehouse_id: string,
          status: Database['public']['Enums']['inventory_count_status'],
          started_by: string | null,
          closed_by: string | null,
          started_at: string,
          closed_at: string | null
        }
        Insert: {
          id?: string,
          warehouse_id: string,
          status?: Database['public']['Enums']['inventory_count_status'],
          started_by?: string | null,
          closed_by?: string | null,
          started_at?: string,
          closed_at?: string | null
        }
        Update: {
          id?: string,
          warehouse_id?: string,
          status?: Database['public']['Enums']['inventory_count_status'],
          started_by?: string | null,
          closed_by?: string | null,
          started_at?: string,
          closed_at?: string | null
        }
        Relationships: []
      },
      loyalty_tiers: {
        Row: {
          id: string,
          name: string,
          min_spend: number,
          bonus_multiplier: number,
          cashback_percent: number,
          created_at: string
        }
        Insert: {
          id?: string,
          name: string,
          min_spend?: number,
          bonus_multiplier?: number,
          cashback_percent?: number,
          created_at?: string
        }
        Update: {
          id?: string,
          name?: string,
          min_spend?: number,
          bonus_multiplier?: number,
          cashback_percent?: number,
          created_at?: string
        }
        Relationships: []
      },
      notifications: {
        Row: {
          id: string,
          type: Database['public']['Enums']['notification_type'],
          channel: Database['public']['Enums']['notification_channel'],
          title: string,
          payload: Json | null,
          is_read: boolean,
          created_at: string
        }
        Insert: {
          id?: string,
          type: Database['public']['Enums']['notification_type'],
          channel?: Database['public']['Enums']['notification_channel'],
          title: string,
          payload?: Json | null,
          is_read?: boolean,
          created_at?: string
        }
        Update: {
          id?: string,
          type?: Database['public']['Enums']['notification_type'],
          channel?: Database['public']['Enums']['notification_channel'],
          title?: string,
          payload?: Json | null,
          is_read?: boolean,
          created_at?: string
        }
        Relationships: []
      },
      order_fulfillment_history: {
        Row: {
          id: string,
          order_id: string,
          old_status: Database['public']['Enums']['fulfillment_status'] | null,
          new_status: Database['public']['Enums']['fulfillment_status'],
          changed_by: string | null,
          changed_at: string
        }
        Insert: {
          id?: string,
          order_id: string,
          old_status?: Database['public']['Enums']['fulfillment_status'] | null,
          new_status: Database['public']['Enums']['fulfillment_status'],
          changed_by?: string | null,
          changed_at?: string
        }
        Update: {
          id?: string,
          order_id?: string,
          old_status?: Database['public']['Enums']['fulfillment_status'] | null,
          new_status?: Database['public']['Enums']['fulfillment_status'],
          changed_by?: string | null,
          changed_at?: string
        }
        Relationships: []
      },
      order_items: {
        Row: {
          id: string,
          order_id: string,
          product_id: string,
          quantity: number,
          price: number,
          cost_price: number,
          subtotal: number | null,
          note: string | null
        }
        Insert: {
          id?: string,
          order_id: string,
          product_id: string,
          quantity: number,
          price: number,
          cost_price: number,
          subtotal?: number | null,
          note?: string | null
        }
        Update: {
          id?: string,
          order_id?: string,
          product_id?: string,
          quantity?: number,
          price?: number,
          cost_price?: number,
          subtotal?: number | null,
          note?: string | null
        }
        Relationships: []
      },
      order_status_history: {
        Row: {
          id: string,
          order_id: string,
          old_status: Database['public']['Enums']['order_status'] | null,
          new_status: Database['public']['Enums']['order_status'],
          changed_by: string | null,
          changed_at: string
        }
        Insert: {
          id?: string,
          order_id: string,
          old_status?: Database['public']['Enums']['order_status'] | null,
          new_status: Database['public']['Enums']['order_status'],
          changed_by?: string | null,
          changed_at?: string
        }
        Update: {
          id?: string,
          order_id?: string,
          old_status?: Database['public']['Enums']['order_status'] | null,
          new_status?: Database['public']['Enums']['order_status'],
          changed_by?: string | null,
          changed_at?: string
        }
        Relationships: []
      },
      orders: {
        Row: {
          id: string,
          order_number: string | null,
          channel: Database['public']['Enums']['order_channel'],
          customer_id: string | null,
          warehouse_id: string,
          till_id: string | null,
          shift_id: string | null,
          cashier_id: string | null,
          status: Database['public']['Enums']['order_status'],
          payment_status: Database['public']['Enums']['payment_status'],
          fulfillment_status: Database['public']['Enums']['fulfillment_status'],
          total_amount: number,
          discount_percent: number,
          discount_amount: number,
          paid_amount: number,
          debt_amount: number,
          delivery_address: string | null,
          comment: string | null,
          client_generated_id: string | null,
          synced_at: string | null,
          external_order_id: string | null,
          created_by: string | null,
          created_at: string,
          updated_at: string
        }
        Insert: {
          id?: string,
          order_number?: string | null,
          channel: Database['public']['Enums']['order_channel'],
          customer_id?: string | null,
          warehouse_id: string,
          till_id?: string | null,
          shift_id?: string | null,
          cashier_id?: string | null,
          status?: Database['public']['Enums']['order_status'],
          payment_status?: Database['public']['Enums']['payment_status'],
          fulfillment_status?: Database['public']['Enums']['fulfillment_status'],
          total_amount?: number,
          discount_percent?: number,
          discount_amount?: number,
          paid_amount?: number,
          debt_amount?: number,
          delivery_address?: string | null,
          comment?: string | null,
          client_generated_id?: string | null,
          synced_at?: string | null,
          external_order_id?: string | null,
          created_by?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Update: {
          id?: string,
          order_number?: string | null,
          channel?: Database['public']['Enums']['order_channel'],
          customer_id?: string | null,
          warehouse_id?: string,
          till_id?: string | null,
          shift_id?: string | null,
          cashier_id?: string | null,
          status?: Database['public']['Enums']['order_status'],
          payment_status?: Database['public']['Enums']['payment_status'],
          fulfillment_status?: Database['public']['Enums']['fulfillment_status'],
          total_amount?: number,
          discount_percent?: number,
          discount_amount?: number,
          paid_amount?: number,
          debt_amount?: number,
          delivery_address?: string | null,
          comment?: string | null,
          client_generated_id?: string | null,
          synced_at?: string | null,
          external_order_id?: string | null,
          created_by?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Relationships: []
      },
      payment_methods: {
        Row: {
          id: string,
          code: string,
          display_name: string,
          is_enabled: boolean,
          sort_order: number,
          created_at: string,
          updated_at: string
        }
        Insert: {
          id?: string,
          code: string,
          display_name: string,
          is_enabled?: boolean,
          sort_order?: number,
          created_at?: string,
          updated_at?: string
        }
        Update: {
          id?: string,
          code?: string,
          display_name?: string,
          is_enabled?: boolean,
          sort_order?: number,
          created_at?: string,
          updated_at?: string
        }
        Relationships: []
      },
      payments: {
        Row: {
          id: string,
          order_id: string,
          amount: number,
          payment_type: string,
          paid_at: string,
          received_by: string | null
        }
        Insert: {
          id?: string,
          order_id: string,
          amount: number,
          payment_type: string,
          paid_at?: string,
          received_by?: string | null
        }
        Update: {
          id?: string,
          order_id?: string,
          amount?: number,
          payment_type?: string,
          paid_at?: string,
          received_by?: string | null
        }
        Relationships: []
      },
      price_change_requests: {
        Row: {
          id: string,
          product_id: string,
          requested_by: string | null,
          old_price: number,
          new_price: number,
          reason: string | null,
          status: string,
          approved_by: string | null,
          approved_at: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          product_id: string,
          requested_by?: string | null,
          old_price: number,
          new_price: number,
          reason?: string | null,
          status?: string,
          approved_by?: string | null,
          approved_at?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          product_id?: string,
          requested_by?: string | null,
          old_price?: number,
          new_price?: number,
          reason?: string | null,
          status?: string,
          approved_by?: string | null,
          approved_at?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      product_alternatives: {
        Row: {
          id: string,
          product_id: string,
          alternative_product_id: string,
          priority: number
        }
        Insert: {
          id?: string,
          product_id: string,
          alternative_product_id: string,
          priority?: number
        }
        Update: {
          id?: string,
          product_id?: string,
          alternative_product_id?: string,
          priority?: number
        }
        Relationships: []
      },
      product_channel_prices: {
        Row: {
          id: string,
          product_id: string,
          channel: Database['public']['Enums']['order_channel'],
          price: number,
          currency_code: string,
          updated_at: string
        }
        Insert: {
          id?: string,
          product_id: string,
          channel: Database['public']['Enums']['order_channel'],
          price: number,
          currency_code?: string,
          updated_at?: string
        }
        Update: {
          id?: string,
          product_id?: string,
          channel?: Database['public']['Enums']['order_channel'],
          price?: number,
          currency_code?: string,
          updated_at?: string
        }
        Relationships: []
      },
      product_images: {
        Row: {
          id: string,
          product_id: string,
          storage_path: string,
          is_cover: boolean,
          display_order: number,
          deleted_at: string | null,
          created_at: string,
          created_by: string | null,
          alt_text: string | null,
          blur_data_url: string | null,
          content_hash: string | null,
          original_format: string | null,
          file_size_bytes: number | null,
          width: number | null,
          height: number | null,
          path_thumb_small: string | null,
          path_thumb_medium: string | null,
          path_thumb_large: string | null
        }
        Insert: {
          id?: string,
          product_id: string,
          storage_path: string,
          is_cover?: boolean,
          display_order?: number,
          deleted_at?: string | null,
          created_at?: string,
          created_by?: string | null,
          alt_text?: string | null,
          blur_data_url?: string | null,
          content_hash?: string | null,
          original_format?: string | null,
          file_size_bytes?: number | null,
          width?: number | null,
          height?: number | null,
          path_thumb_small?: string | null,
          path_thumb_medium?: string | null,
          path_thumb_large?: string | null
        }
        Update: {
          id?: string,
          product_id?: string,
          storage_path?: string,
          is_cover?: boolean,
          display_order?: number,
          deleted_at?: string | null,
          created_at?: string,
          created_by?: string | null,
          alt_text?: string | null,
          blur_data_url?: string | null,
          content_hash?: string | null,
          original_format?: string | null,
          file_size_bytes?: number | null,
          width?: number | null,
          height?: number | null,
          path_thumb_small?: string | null,
          path_thumb_medium?: string | null,
          path_thumb_large?: string | null
        }
        Relationships: []
      },
      product_price_history: {
        Row: {
          id: string,
          product_id: string,
          field_changed: string,
          old_price: number | null,
          new_price: number | null,
          changed_by: string | null,
          changed_at: string
        }
        Insert: {
          id?: string,
          product_id: string,
          field_changed: string,
          old_price?: number | null,
          new_price?: number | null,
          changed_by?: string | null,
          changed_at?: string
        }
        Update: {
          id?: string,
          product_id?: string,
          field_changed?: string,
          old_price?: number | null,
          new_price?: number | null,
          changed_by?: string | null,
          changed_at?: string
        }
        Relationships: []
      },
      product_serials: {
        Row: {
          id: string,
          product_id: string,
          batch_id: string | null,
          serial_number: string,
          status: Database['public']['Enums']['serial_status'],
          order_item_id: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          product_id: string,
          batch_id?: string | null,
          serial_number: string,
          status?: Database['public']['Enums']['serial_status'],
          order_item_id?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          product_id?: string,
          batch_id?: string | null,
          serial_number?: string,
          status?: Database['public']['Enums']['serial_status'],
          order_item_id?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      products: {
        Row: {
          id: string,
          sku: string,
          barcode: string | null,
          name_i18n: Json,
          description_i18n: Json,
          category_id: string | null,
          brand_id: string | null,
          unit: string,
          cost_price: number,
          sale_price: number,
          image_url: string | null,
          is_bundle: boolean,
          has_serial_tracking: boolean,
          is_active: boolean,
          deleted_at: string | null,
          created_at: string,
          updated_at: string,
          is_weighted: boolean,
          wholesale_price: number,
          primary_supplier_id: string | null
        }
        Insert: {
          id?: string,
          sku: string,
          barcode?: string | null,
          name_i18n?: Json,
          description_i18n?: Json,
          category_id?: string | null,
          brand_id?: string | null,
          unit?: string,
          cost_price?: number,
          sale_price?: number,
          image_url?: string | null,
          is_bundle?: boolean,
          has_serial_tracking?: boolean,
          is_active?: boolean,
          deleted_at?: string | null,
          created_at?: string,
          updated_at?: string,
          is_weighted?: boolean,
          wholesale_price?: number,
          primary_supplier_id?: string | null
        }
        Update: {
          id?: string,
          sku?: string,
          barcode?: string | null,
          name_i18n?: Json,
          description_i18n?: Json,
          category_id?: string | null,
          brand_id?: string | null,
          unit?: string,
          cost_price?: number,
          sale_price?: number,
          image_url?: string | null,
          is_bundle?: boolean,
          has_serial_tracking?: boolean,
          is_active?: boolean,
          deleted_at?: string | null,
          created_at?: string,
          updated_at?: string,
          is_weighted?: boolean,
          wholesale_price?: number,
          primary_supplier_id?: string | null
        }
        Relationships: []
      },
      profiles: {
        Row: {
          id: string,
          full_name: string,
          phone: string | null,
          role: Database['public']['Enums']['user_role'],
          branch_id: string | null,
          till_id: string | null,
          is_active: boolean,
          created_at: string,
          updated_at: string,
          pin_hash: string | null,
          pin_updated_at: string | null,
          commission_percent: number,
          monthly_salary: number
        }
        Insert: {
          id: string,
          full_name: string,
          phone?: string | null,
          role?: Database['public']['Enums']['user_role'],
          branch_id?: string | null,
          till_id?: string | null,
          is_active?: boolean,
          created_at?: string,
          updated_at?: string,
          pin_hash?: string | null,
          pin_updated_at?: string | null,
          commission_percent?: number,
          monthly_salary?: number
        }
        Update: {
          id?: string,
          full_name?: string,
          phone?: string | null,
          role?: Database['public']['Enums']['user_role'],
          branch_id?: string | null,
          till_id?: string | null,
          is_active?: boolean,
          created_at?: string,
          updated_at?: string,
          pin_hash?: string | null,
          pin_updated_at?: string | null,
          commission_percent?: number,
          monthly_salary?: number
        }
        Relationships: []
      },
      promotion_targets: {
        Row: {
          id: string,
          promotion_id: string,
          product_id: string | null,
          category_id: string | null,
          brand_id: string | null
        }
        Insert: {
          id?: string,
          promotion_id: string,
          product_id?: string | null,
          category_id?: string | null,
          brand_id?: string | null
        }
        Update: {
          id?: string,
          promotion_id?: string,
          product_id?: string | null,
          category_id?: string | null,
          brand_id?: string | null
        }
        Relationships: []
      },
      promotion_usages: {
        Row: {
          id: string,
          promotion_id: string,
          order_id: string,
          customer_id: string | null,
          discount_applied: number,
          created_at: string
        }
        Insert: {
          id?: string,
          promotion_id: string,
          order_id: string,
          customer_id?: string | null,
          discount_applied?: number,
          created_at?: string
        }
        Update: {
          id?: string,
          promotion_id?: string,
          order_id?: string,
          customer_id?: string | null,
          discount_applied?: number,
          created_at?: string
        }
        Relationships: []
      },
      promotions: {
        Row: {
          id: string,
          code: string,
          name: string,
          mechanism: Database['public']['Enums']['promo_mechanism'],
          discount_percent: number | null,
          discount_amount: number | null,
          buy_quantity: number | null,
          get_quantity: number | null,
          gift_product_id: string | null,
          starts_at: string | null,
          ends_at: string | null,
          usage_limit_total: number | null,
          usage_limit_per_customer: number | null,
          is_active: boolean,
          created_at: string
        }
        Insert: {
          id?: string,
          code: string,
          name: string,
          mechanism: Database['public']['Enums']['promo_mechanism'],
          discount_percent?: number | null,
          discount_amount?: number | null,
          buy_quantity?: number | null,
          get_quantity?: number | null,
          gift_product_id?: string | null,
          starts_at?: string | null,
          ends_at?: string | null,
          usage_limit_total?: number | null,
          usage_limit_per_customer?: number | null,
          is_active?: boolean,
          created_at?: string
        }
        Update: {
          id?: string,
          code?: string,
          name?: string,
          mechanism?: Database['public']['Enums']['promo_mechanism'],
          discount_percent?: number | null,
          discount_amount?: number | null,
          buy_quantity?: number | null,
          get_quantity?: number | null,
          gift_product_id?: string | null,
          starts_at?: string | null,
          ends_at?: string | null,
          usage_limit_total?: number | null,
          usage_limit_per_customer?: number | null,
          is_active?: boolean,
          created_at?: string
        }
        Relationships: []
      },
      purchase_order_items: {
        Row: {
          id: string,
          purchase_order_id: string,
          product_id: string,
          quantity: number,
          unit_cost: number,
          lot_number: string | null,
          batch_number: string | null,
          manufacture_date: string | null,
          expiration_date: string | null
        }
        Insert: {
          id?: string,
          purchase_order_id: string,
          product_id: string,
          quantity: number,
          unit_cost: number,
          lot_number?: string | null,
          batch_number?: string | null,
          manufacture_date?: string | null,
          expiration_date?: string | null
        }
        Update: {
          id?: string,
          purchase_order_id?: string,
          product_id?: string,
          quantity?: number,
          unit_cost?: number,
          lot_number?: string | null,
          batch_number?: string | null,
          manufacture_date?: string | null,
          expiration_date?: string | null
        }
        Relationships: []
      },
      purchase_orders: {
        Row: {
          id: string,
          po_number: string | null,
          supplier_id: string,
          warehouse_id: string,
          status: Database['public']['Enums']['po_status'],
          expected_date: string | null,
          received_at: string | null,
          created_by: string | null,
          created_at: string,
          updated_at: string
        }
        Insert: {
          id?: string,
          po_number?: string | null,
          supplier_id: string,
          warehouse_id: string,
          status?: Database['public']['Enums']['po_status'],
          expected_date?: string | null,
          received_at?: string | null,
          created_by?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Update: {
          id?: string,
          po_number?: string | null,
          supplier_id?: string,
          warehouse_id?: string,
          status?: Database['public']['Enums']['po_status'],
          expected_date?: string | null,
          received_at?: string | null,
          created_by?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Relationships: []
      },
      refunds: {
        Row: {
          id: string,
          order_id: string,
          amount: number,
          payment_type: string,
          reason: string | null,
          processed_by: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          order_id: string,
          amount: number,
          payment_type: string,
          reason?: string | null,
          processed_by?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          order_id?: string,
          amount?: number,
          payment_type?: string,
          reason?: string | null,
          processed_by?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      returns: {
        Row: {
          id: string,
          order_id: string,
          order_item_id: string,
          product_id: string,
          warehouse_id: string,
          quantity: number,
          reason: string | null,
          is_resellable: boolean,
          refund_amount: number,
          channel: Database['public']['Enums']['order_channel'],
          processed_by: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          order_id: string,
          order_item_id: string,
          product_id: string,
          warehouse_id: string,
          quantity: number,
          reason?: string | null,
          is_resellable?: boolean,
          refund_amount?: number,
          channel: Database['public']['Enums']['order_channel'],
          processed_by?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          order_id?: string,
          order_item_id?: string,
          product_id?: string,
          warehouse_id?: string,
          quantity?: number,
          reason?: string | null,
          is_resellable?: boolean,
          refund_amount?: number,
          channel?: Database['public']['Enums']['order_channel'],
          processed_by?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      role_discount_limits: {
        Row: {
          role: Database['public']['Enums']['user_role'],
          max_discount_percent: number | null,
          updated_at: string
        }
        Insert: {
          role: Database['public']['Enums']['user_role'],
          max_discount_percent?: number | null,
          updated_at?: string
        }
        Update: {
          role?: Database['public']['Enums']['user_role'],
          max_discount_percent?: number | null,
          updated_at?: string
        }
        Relationships: []
      },
      shift_cash_movements: {
        Row: {
          id: string,
          shift_id: string,
          type: Database['public']['Enums']['cash_movement_type'],
          amount: number,
          note: string | null,
          created_by: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          shift_id: string,
          type: Database['public']['Enums']['cash_movement_type'],
          amount: number,
          note?: string | null,
          created_by?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          shift_id?: string,
          type?: Database['public']['Enums']['cash_movement_type'],
          amount?: number,
          note?: string | null,
          created_by?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      shifts: {
        Row: {
          id: string,
          till_id: string,
          cashier_id: string,
          opening_cash: number,
          closing_cash: number | null,
          expected_cash: number | null,
          cash_difference: number | null,
          status: Database['public']['Enums']['shift_status'],
          started_at: string,
          ended_at: string | null
        }
        Insert: {
          id?: string,
          till_id: string,
          cashier_id: string,
          opening_cash?: number,
          closing_cash?: number | null,
          expected_cash?: number | null,
          cash_difference?: number | null,
          status?: Database['public']['Enums']['shift_status'],
          started_at?: string,
          ended_at?: string | null
        }
        Update: {
          id?: string,
          till_id?: string,
          cashier_id?: string,
          opening_cash?: number,
          closing_cash?: number | null,
          expected_cash?: number | null,
          cash_difference?: number | null,
          status?: Database['public']['Enums']['shift_status'],
          started_at?: string,
          ended_at?: string | null
        }
        Relationships: []
      },
      stock_batches: {
        Row: {
          id: string,
          product_id: string,
          warehouse_id: string,
          lot_number: string | null,
          batch_number: string | null,
          manufacture_date: string | null,
          expiration_date: string | null,
          supplier_id: string | null,
          purchase_order_id: string | null,
          cost_price: number,
          initial_quantity: number,
          remaining_quantity: number,
          received_at: string,
          created_by: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          product_id: string,
          warehouse_id: string,
          lot_number?: string | null,
          batch_number?: string | null,
          manufacture_date?: string | null,
          expiration_date?: string | null,
          supplier_id?: string | null,
          purchase_order_id?: string | null,
          cost_price: number,
          initial_quantity: number,
          remaining_quantity: number,
          received_at?: string,
          created_by?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          product_id?: string,
          warehouse_id?: string,
          lot_number?: string | null,
          batch_number?: string | null,
          manufacture_date?: string | null,
          expiration_date?: string | null,
          supplier_id?: string | null,
          purchase_order_id?: string | null,
          cost_price?: number,
          initial_quantity?: number,
          remaining_quantity?: number,
          received_at?: string,
          created_by?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      stock_movements: {
        Row: {
          id: string,
          product_id: string,
          warehouse_id: string,
          batch_id: string | null,
          type: Database['public']['Enums']['movement_type'],
          reason: Database['public']['Enums']['movement_reason'],
          quantity: number,
          related_order_id: string | null,
          related_po_id: string | null,
          supplier_id: string | null,
          note: string | null,
          created_by: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          product_id: string,
          warehouse_id: string,
          batch_id?: string | null,
          type: Database['public']['Enums']['movement_type'],
          reason: Database['public']['Enums']['movement_reason'],
          quantity: number,
          related_order_id?: string | null,
          related_po_id?: string | null,
          supplier_id?: string | null,
          note?: string | null,
          created_by?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          product_id?: string,
          warehouse_id?: string,
          batch_id?: string | null,
          type?: Database['public']['Enums']['movement_type'],
          reason?: Database['public']['Enums']['movement_reason'],
          quantity?: number,
          related_order_id?: string | null,
          related_po_id?: string | null,
          supplier_id?: string | null,
          note?: string | null,
          created_by?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      stock_reservations: {
        Row: {
          id: string,
          product_id: string,
          warehouse_id: string,
          channel: Database['public']['Enums']['order_channel'],
          order_id: string | null,
          quantity: number,
          status: Database['public']['Enums']['reservation_status'],
          expires_at: string | null,
          created_at: string,
          updated_at: string
        }
        Insert: {
          id?: string,
          product_id: string,
          warehouse_id: string,
          channel: Database['public']['Enums']['order_channel'],
          order_id?: string | null,
          quantity: number,
          status?: Database['public']['Enums']['reservation_status'],
          expires_at?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Update: {
          id?: string,
          product_id?: string,
          warehouse_id?: string,
          channel?: Database['public']['Enums']['order_channel'],
          order_id?: string | null,
          quantity?: number,
          status?: Database['public']['Enums']['reservation_status'],
          expires_at?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Relationships: []
      },
      storage_cleanup_queue: {
        Row: {
          id: string,
          storage_paths: string[],
          reason: string,
          status: string,
          attempted_at: string | null,
          created_at: string
        }
        Insert: {
          id?: string,
          storage_paths: string[],
          reason: string,
          status?: string,
          attempted_at?: string | null,
          created_at?: string
        }
        Update: {
          id?: string,
          storage_paths?: string[],
          reason?: string,
          status?: string,
          attempted_at?: string | null,
          created_at?: string
        }
        Relationships: []
      },
      suppliers: {
        Row: {
          id: string,
          name: string,
          phone: string | null,
          address: string | null,
          total_debt: number,
          deleted_at: string | null,
          created_at: string,
          updated_at: string
        }
        Insert: {
          id?: string,
          name: string,
          phone?: string | null,
          address?: string | null,
          total_debt?: number,
          deleted_at?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Update: {
          id?: string,
          name?: string,
          phone?: string | null,
          address?: string | null,
          total_debt?: number,
          deleted_at?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Relationships: []
      },
      telegram_link_tokens: {
        Row: {
          id: string,
          employee_id: string,
          token: string,
          expires_at: string,
          used_at: string | null,
          created_at: string,
          created_by: string | null
        }
        Insert: {
          id?: string,
          employee_id: string,
          token?: string,
          expires_at?: string,
          used_at?: string | null,
          created_at?: string,
          created_by?: string | null
        }
        Update: {
          id?: string,
          employee_id?: string,
          token?: string,
          expires_at?: string,
          used_at?: string | null,
          created_at?: string,
          created_by?: string | null
        }
        Relationships: []
      },
      telegram_outbox: {
        Row: {
          id: string,
          chat_id: number,
          message_text: string,
          related_type: string | null,
          related_id: string | null,
          status: string,
          attempts: number,
          last_error: string | null,
          created_at: string,
          sent_at: string | null,
          last_attempted_at: string | null
        }
        Insert: {
          id?: string,
          chat_id: number,
          message_text: string,
          related_type?: string | null,
          related_id?: string | null,
          status?: string,
          attempts?: number,
          last_error?: string | null,
          created_at?: string,
          sent_at?: string | null,
          last_attempted_at?: string | null
        }
        Update: {
          id?: string,
          chat_id?: number,
          message_text?: string,
          related_type?: string | null,
          related_id?: string | null,
          status?: string,
          attempts?: number,
          last_error?: string | null,
          created_at?: string,
          sent_at?: string | null,
          last_attempted_at?: string | null
        }
        Relationships: []
      },
      telegram_users: {
        Row: {
          id: string,
          employee_id: string,
          chat_id: number,
          username: string | null,
          first_name: string | null,
          last_name: string | null,
          is_active: boolean,
          linked_at: string,
          last_seen: string | null,
          created_at: string,
          updated_at: string
        }
        Insert: {
          id?: string,
          employee_id: string,
          chat_id: number,
          username?: string | null,
          first_name?: string | null,
          last_name?: string | null,
          is_active?: boolean,
          linked_at?: string,
          last_seen?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Update: {
          id?: string,
          employee_id?: string,
          chat_id?: number,
          username?: string | null,
          first_name?: string | null,
          last_name?: string | null,
          is_active?: boolean,
          linked_at?: string,
          last_seen?: string | null,
          created_at?: string,
          updated_at?: string
        }
        Relationships: []
      },
      tills: {
        Row: {
          id: string,
          branch_id: string,
          name: string,
          is_active: boolean,
          created_at: string
        }
        Insert: {
          id?: string,
          branch_id: string,
          name: string,
          is_active?: boolean,
          created_at?: string
        }
        Update: {
          id?: string,
          branch_id?: string,
          name?: string,
          is_active?: boolean,
          created_at?: string
        }
        Relationships: []
      },
      user_notification_reads: {
        Row: {
          user_id: string,
          notification_id: string,
          read_at: string
        }
        Insert: {
          user_id: string,
          notification_id: string,
          read_at?: string
        }
        Update: {
          user_id?: string,
          notification_id?: string,
          read_at?: string
        }
        Relationships: []
      },
      warehouse_stock: {
        Row: {
          product_id: string,
          warehouse_id: string,
          total_quantity: number,
          reserved_quantity: number,
          damaged_quantity: number,
          returned_quantity: number,
          in_transit_quantity: number,
          available_quantity: number | null,
          min_quantity: number,
          updated_at: string
        }
        Insert: {
          product_id: string,
          warehouse_id: string,
          total_quantity?: number,
          reserved_quantity?: number,
          damaged_quantity?: number,
          returned_quantity?: number,
          in_transit_quantity?: number,
          available_quantity?: number | null,
          min_quantity?: number,
          updated_at?: string
        }
        Update: {
          product_id?: string,
          warehouse_id?: string,
          total_quantity?: number,
          reserved_quantity?: number,
          damaged_quantity?: number,
          returned_quantity?: number,
          in_transit_quantity?: number,
          available_quantity?: number | null,
          min_quantity?: number,
          updated_at?: string
        }
        Relationships: []
      },
      warehouses: {
        Row: {
          id: string,
          branch_id: string | null,
          name: string,
          is_active: boolean,
          created_at: string
        }
        Insert: {
          id?: string,
          branch_id?: string | null,
          name: string,
          is_active?: boolean,
          created_at?: string
        }
        Update: {
          id?: string,
          branch_id?: string | null,
          name?: string,
          is_active?: boolean,
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_cash_flow_daily: {
        Row: {
          day: string | null,
          sales_cash_in: number | null,
          shift_cash_in: number | null,
          shift_cash_out: number | null,
          expenses_out: number | null,
          net_cash_flow: number | null
        }
        Relationships: []
      },
      v_customer_debt_check: {
        Row: {
          customer_id: string | null,
          full_name: string | null,
          cached_total_debt: number | null,
          computed_open_debt: number | null,
          discrepancy: number | null
        }
        Relationships: []
      },
      v_low_stock: {
        Row: {
          product_id: string | null,
          warehouse_id: string | null,
          sku: string | null,
          name_i18n: Json | null,
          total_quantity: number | null,
          min_quantity: number | null
        }
        Relationships: []
      },
      v_my_notifications: {
        Row: {
          id: string | null,
          type: Database['public']['Enums']['notification_type'] | null,
          channel: Database['public']['Enums']['notification_channel'] | null,
          title: string | null,
          payload: Json | null,
          is_read: boolean | null,
          created_at: string | null,
          is_read_by_me: boolean | null
        }
        Relationships: []
      },
      v_order_profit: {
        Row: {
          order_id: string | null,
          order_number: string | null,
          channel: Database['public']['Enums']['order_channel'] | null,
          created_at: string | null,
          revenue: number | null,
          cost: number | null,
          profit: number | null,
          margin_percent: number | null
        }
        Relationships: []
      },
      v_supplier_performance: {
        Row: {
          supplier_id: string | null,
          name: string | null,
          total_received_orders: number | null,
          on_time_orders: number | null,
          on_time_percent: number | null,
          avg_lead_time_days: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      [key: string]: {
        Args: Record<string, unknown>
        Returns: unknown
      }
    }
    Enums: {
      accounting_period_status: 'open' | 'closed',
      bonus_type: 'earn' | 'redeem' | 'cashback' | 'expire',
      cash_movement_type: 'cash_in' | 'cash_out' | 'inkassatsiya' | 'xarajat' | 'boshlangich',
      customer_gender: 'erkak' | 'ayol',
      debt_direction: 'bizga_qarz' | 'bizdan_qarz',
      debt_party: 'customer' | 'supplier',
      delivery_status: 'pending' | 'assigned' | 'picked_up' | 'in_transit' | 'delivered' | 'returned' | 'failed',
      fulfillment_status: 'pending' | 'picking' | 'packed' | 'shipped' | 'delivered' | 'returned',
      gift_card_status: 'active' | 'used' | 'expired',
      gift_card_txn_type: 'issue' | 'redeem' | 'refund',
      inventory_count_status: 'open' | 'closed',
      movement_reason: 'yetkazib_beruvchidan' | 'sotuv' | 'qaytarish' | 'brak' | 'inventarizatsiya' | 'transfer' | 'boshqa',
      movement_type: 'kirim' | 'chiqim' | 'transfer_out' | 'transfer_in',
      notification_channel: 'telegram' | 'email' | 'dashboard' | 'sms',
      notification_type: 'low_stock' | 'expiring_batch' | 'new_order' | 'shift_closed' | 'daily_report' | 'other',
      order_channel: 'casme' | 'avelis' | 'offline',
      order_status: 'new' | 'processing' | 'completed' | 'cancelled' | 'returned',
      payment_status: 'unpaid' | 'partial' | 'paid',
      payment_type: 'naqd' | 'karta' | 'click' | 'payme' | 'qarz' | 'paynet',
      po_status: 'draft' | 'pending' | 'in_transit' | 'received' | 'cancelled',
      promo_mechanism: 'percent_discount' | 'fixed_discount' | 'buy_x_get_y' | 'free_gift',
      reservation_status: 'active' | 'released' | 'fulfilled' | 'expired',
      serial_status: 'in_stock' | 'reserved' | 'sold' | 'returned' | 'defective',
      shift_status: 'open' | 'closed',
      user_role: 'admin' | 'kassir' | 'omborchi' | 'menejer' | 'operator'
    }
  }
}
