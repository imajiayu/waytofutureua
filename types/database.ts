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
    PostgrestVersion: "14.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      donation_status_history: {
        Row: {
          changed_at: string
          donation_id: number
          from_status: string | null
          id: number
          to_status: string
        }
        Insert: {
          changed_at?: string
          donation_id: number
          from_status?: string | null
          id?: number
          to_status: string
        }
        Update: {
          changed_at?: string
          donation_id?: number
          from_status?: string | null
          id?: number
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "donation_status_history_donation_id_fkey"
            columns: ["donation_id"]
            isOneToOne: false
            referencedRelation: "donations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "donation_status_history_donation_id_fkey"
            columns: ["donation_id"]
            isOneToOne: false
            referencedRelation: "order_donations_secure"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "donation_status_history_donation_id_fkey"
            columns: ["donation_id"]
            isOneToOne: false
            referencedRelation: "public_project_donations"
            referencedColumns: ["id"]
          },
        ]
      }
      donations: {
        Row: {
          amount: number
          contact_telegram: string | null
          contact_whatsapp: string | null
          created_at: string | null
          currency: string | null
          donated_at: string
          donation_public_id: string
          donation_status: string
          donor_email: string
          donor_message: string | null
          donor_name: string
          id: number
          locale: string | null
          order_reference: string
          payment_method: string | null
          project_id: number
          updated_at: string
        }
        Insert: {
          amount: number
          contact_telegram?: string | null
          contact_whatsapp?: string | null
          created_at?: string | null
          currency?: string | null
          donated_at?: string
          donation_public_id: string
          donation_status?: string | null
          donor_email: string
          donor_message?: string | null
          donor_name: string
          id?: number
          locale?: string | null
          order_reference: string
          payment_method?: string | null
          project_id: number
          updated_at?: string
        }
        Update: {
          amount?: number
          contact_telegram?: string | null
          contact_whatsapp?: string | null
          created_at?: string | null
          currency?: string | null
          donated_at?: string
          donation_public_id?: string
          donation_status?: string
          donor_email?: string
          donor_message?: string | null
          donor_name?: string
          id?: number
          locale?: string | null
          order_reference?: string
          payment_method?: string | null
          project_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_project"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "order_donations_secure"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "fk_project"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_stats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_project"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      donor_comments: {
        Row: {
          content: string
          created_at: string
          display_name: string
          donor_email: string
          id: number
          is_featured: boolean
          is_hidden: boolean
          updated_at: string
          verified_donation_id: number | null
        }
        Insert: {
          content: string
          created_at?: string
          display_name: string
          donor_email: string
          id?: number
          is_featured?: boolean
          is_hidden?: boolean
          updated_at?: string
          verified_donation_id?: number | null
        }
        Update: {
          content?: string
          created_at?: string
          display_name?: string
          donor_email?: string
          id?: number
          is_featured?: boolean
          is_hidden?: boolean
          updated_at?: string
          verified_donation_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "donor_comments_verified_donation_id_fkey"
            columns: ["verified_donation_id"]
            isOneToOne: false
            referencedRelation: "donations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_subscriptions: {
        Row: {
          email: string
          id: number
          is_subscribed: boolean
          locale: string
          updated_at: string
        }
        Insert: {
          email: string
          id?: number
          is_subscribed?: boolean
          locale: string
          updated_at?: string
        }
        Update: {
          email?: string
          id?: number
          is_subscribed?: boolean
          locale?: string
          updated_at?: string
        }
        Relationships: []
      }
      market_items: {
        Row: {
          created_at: string | null
          currency: string
          fixed_price: number
          id: number
          status: string
          stock_quantity: number
          title_i18n: Json
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          currency?: string
          fixed_price: number
          id?: number
          status?: string
          stock_quantity: number
          title_i18n: Json
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          currency?: string
          fixed_price?: number
          id?: number
          status?: string
          stock_quantity?: number
          title_i18n?: Json
          updated_at?: string | null
        }
        Relationships: []
      }
      market_order_status_history: {
        Row: {
          changed_at: string | null
          from_status: string | null
          id: number
          order_id: number
          to_status: string
        }
        Insert: {
          changed_at?: string | null
          from_status?: string | null
          id?: number
          order_id: number
          to_status: string
        }
        Update: {
          changed_at?: string | null
          from_status?: string | null
          id?: number
          order_id?: number
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "market_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      market_orders: {
        Row: {
          buyer_email: string
          buyer_id: string
          created_at: string | null
          currency: string
          id: number
          item_id: number
          locale: string
          order_reference: string
          payment_method: string
          quantity: number
          shipping_address_line1: string
          shipping_address_line2: string | null
          shipping_city: string
          shipping_country: string
          shipping_name: string
          shipping_phone: string | null
          shipping_postal_code: string
          shipping_state: string | null
          status: string
          total_amount: number
          tracking_carrier: string | null
          tracking_number: string | null
          unit_price: number
          updated_at: string | null
        }
        Insert: {
          buyer_email: string
          buyer_id: string
          created_at?: string | null
          currency?: string
          id?: number
          item_id: number
          locale?: string
          order_reference: string
          payment_method?: string
          quantity?: number
          shipping_address_line1: string
          shipping_address_line2?: string | null
          shipping_city: string
          shipping_country: string
          shipping_name: string
          shipping_phone?: string | null
          shipping_postal_code: string
          shipping_state?: string | null
          status?: string
          total_amount: number
          tracking_carrier?: string | null
          tracking_number?: string | null
          unit_price: number
          updated_at?: string | null
        }
        Update: {
          buyer_email?: string
          buyer_id?: string
          created_at?: string | null
          currency?: string
          id?: number
          item_id?: number
          locale?: string
          order_reference?: string
          payment_method?: string
          quantity?: number
          shipping_address_line1?: string
          shipping_address_line2?: string | null
          shipping_city?: string
          shipping_country?: string
          shipping_name?: string
          shipping_phone?: string | null
          shipping_postal_code?: string
          shipping_state?: string | null
          status?: string
          total_amount?: number
          tracking_carrier?: string | null
          tracking_number?: string | null
          unit_price?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "market_orders_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "market_items"
            referencedColumns: ["id"]
          },
        ]
      }
      page_views: {
        Row: {
          created_at: string
          entity_id: number | null
          event_type: string
          id: number
          locale: string
          page_type: string
          path: string
          referrer: string | null
          session_id: string
          user_agent: string | null
        }
        Insert: {
          created_at?: string
          entity_id?: number | null
          event_type: string
          id?: number
          locale: string
          page_type: string
          path: string
          referrer?: string | null
          session_id: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          entity_id?: number | null
          event_type?: string
          id?: number
          locale?: string
          page_type?: string
          path?: string
          referrer?: string | null
          session_id?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      projects: {
        Row: {
          aggregate_donations: boolean
          created_at: string | null
          current_units: number
          end_date: string | null
          id: number
          is_long_term: boolean | null
          location_i18n: Json | null
          project_name_i18n: Json | null
          start_date: string
          status: string | null
          supported_payment_methods: string[]
          target_units: number | null
          unit_name_i18n: Json | null
          unit_price: number
          updated_at: string | null
        }
        Insert: {
          aggregate_donations?: boolean
          created_at?: string | null
          current_units?: number
          end_date?: string | null
          id?: number
          is_long_term?: boolean | null
          location_i18n?: Json | null
          project_name_i18n?: Json | null
          start_date: string
          status?: string | null
          supported_payment_methods?: string[]
          target_units?: number | null
          unit_name_i18n?: Json | null
          unit_price: number
          updated_at?: string | null
        }
        Update: {
          aggregate_donations?: boolean
          created_at?: string | null
          current_units?: number
          end_date?: string | null
          id?: number
          is_long_term?: boolean | null
          location_i18n?: Json | null
          project_name_i18n?: Json | null
          start_date?: string
          status?: string | null
          supported_payment_methods?: string[]
          target_units?: number | null
          unit_name_i18n?: Json | null
          unit_price?: number
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      market_orders_public: {
        Row: {
          buyer_email_obfuscated: string | null
          created_at: string | null
          currency: string | null
          item_id: number | null
          order_reference: string | null
          quantity: number | null
          shipping_country: string | null
          status: string | null
          total_amount: number | null
          updated_at: string | null
        }
        Insert: {
          buyer_email_obfuscated?: never
          created_at?: string | null
          currency?: string | null
          item_id?: number | null
          order_reference?: string | null
          quantity?: number | null
          shipping_country?: string | null
          status?: string | null
          total_amount?: number | null
          updated_at?: string | null
        }
        Update: {
          buyer_email_obfuscated?: never
          created_at?: string | null
          currency?: string | null
          item_id?: number | null
          order_reference?: string | null
          quantity?: number | null
          shipping_country?: string | null
          status?: string | null
          total_amount?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "market_orders_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "market_items"
            referencedColumns: ["id"]
          },
        ]
      }
      order_donations_secure: {
        Row: {
          aggregate_donations: boolean | null
          amount: number | null
          donation_public_id: string | null
          donation_status: string | null
          donor_email_obfuscated: string | null
          id: number | null
          location_i18n: Json | null
          order_reference: string | null
          project_id: number | null
          project_name_i18n: Json | null
          unit_name_i18n: Json | null
        }
        Relationships: []
      }
      project_stats: {
        Row: {
          aggregate_donations: boolean | null
          current_units: number | null
          donation_count: number | null
          end_date: string | null
          id: number | null
          is_long_term: boolean | null
          location_i18n: Json | null
          project_name_i18n: Json | null
          start_date: string | null
          status: string | null
          supported_payment_methods: string[] | null
          target_units: number | null
          total_raised: number | null
          unit_name_i18n: Json | null
          unit_price: number | null
        }
        Relationships: []
      }
      public_donor_comments: {
        Row: {
          content: string | null
          created_at: string | null
          display_name: string | null
          id: number | null
          is_featured: boolean | null
          projects: Json | null
        }
        Insert: {
          content?: string | null
          created_at?: string | null
          display_name?: string | null
          id?: number | null
          is_featured?: boolean | null
          projects?: never
        }
        Update: {
          content?: string | null
          created_at?: string | null
          display_name?: string | null
          id?: number | null
          is_featured?: boolean | null
          projects?: never
        }
        Relationships: []
      }
      public_project_donations: {
        Row: {
          amount: number | null
          currency: string | null
          donated_at: string | null
          donation_public_id: string | null
          donation_status: string | null
          donor_email_obfuscated: string | null
          id: number | null
          order_id: string | null
          project_id: number | null
          updated_at: string | null
        }
        Insert: {
          amount?: number | null
          currency?: string | null
          donated_at?: string | null
          donation_public_id?: string | null
          donation_status?: string | null
          donor_email_obfuscated?: never
          id?: number | null
          order_id?: never
          project_id?: number | null
          updated_at?: string | null
        }
        Update: {
          amount?: number | null
          currency?: string | null
          donated_at?: string | null
          donation_public_id?: string | null
          donation_status?: string | null
          donor_email_obfuscated?: never
          id?: number | null
          order_id?: never
          project_id?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_project"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "order_donations_secure"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "fk_project"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_stats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_project"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      create_market_order_atomic: {
        Args: {
          p_buyer_email: string
          p_buyer_id: string
          p_currency: string
          p_item_id: number
          p_locale: string
          p_order_reference: string
          p_payment_method: string
          p_quantity: number
          p_shipping_address_line1: string
          p_shipping_address_line2: string
          p_shipping_city: string
          p_shipping_country: string
          p_shipping_name: string
          p_shipping_phone: string
          p_shipping_postal_code: string
          p_shipping_state: string
          p_total_amount: number
          p_unit_price: number
        }
        Returns: string
      }
      decrement_stock: {
        Args: { p_item_id: number; p_quantity: number }
        Returns: boolean
      }
      expire_stale_market_orders: { Args: never; Returns: number }
      generate_donation_public_id: {
        Args: { project_id_input: number }
        Returns: string
      }
      get_donations_by_email_verified: {
        Args: { p_donation_id: string; p_email: string }
        Returns: {
          aggregate_donations: boolean
          amount: number
          currency: string
          donated_at: string
          donation_public_id: string
          donation_status: string
          donor_email: string
          id: number
          location_i18n: Json
          order_reference: string
          payment_method: string
          project_id: number
          project_name_i18n: Json
          unit_name_i18n: Json
          updated_at: string
        }[]
      }
      get_order_donations: {
        Args: { p_order_reference: string }
        Returns: {
          aggregate_donations: boolean | null
          amount: number | null
          donation_public_id: string | null
          donation_status: string | null
          donor_email_obfuscated: string | null
          id: number | null
          location_i18n: Json | null
          order_reference: string | null
          project_id: number | null
          project_name_i18n: Json | null
          unit_name_i18n: Json | null
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      mark_donation_widget_failed: {
        Args: { p_order_reference: string }
        Returns: number
      }
      restore_stock: {
        Args: { p_item_id: number; p_quantity: number }
        Returns: undefined
      }
      submit_donor_comment: {
        Args: {
          p_content: string
          p_display_name: string
          p_donation_public_id: string
          p_email: string
        }
        Returns: number
      }
      unsubscribe_email: { Args: { p_email: string }; Returns: boolean }
      upsert_email_subscription: {
        Args: { p_email: string; p_locale: string }
        Returns: number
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
