export type UserRole = 'exhibitor' | 'admin';
export type InteractionType = 'static' | 'axis_spin' | 'animation_clip';
export type SpinAxis = 'x' | 'y' | 'z';
export type BoothStatus = 'pending_review' | 'approved' | 'rejected' | 'archived';

export interface Profile {
  id: string;
  display_name: string;
  role: UserRole;
  created_at: string;
}

export interface ProfileInsert {
  id: string;
  display_name: string;
  role?: UserRole;
  created_at?: string;
}

export interface ProfileUpdate {
  display_name?: string;
  role?: UserRole;
}

export interface Booth {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  category: string | null;
  model_url: string;
  poster_url: string;
  interaction_type: InteractionType;
  spin_axis: SpinAxis | null;
  default_rpm: number;
  max_rpm: number;
  status: BoothStatus;
  rejection_reason: string | null;
  slot_index: number | null;
  created_at: string;
  updated_at: string;
}

export interface BoothInsert {
  id?: string;
  owner_id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  model_url: string;
  poster_url: string;
  interaction_type?: InteractionType;
  spin_axis?: SpinAxis | null;
  default_rpm?: number;
  max_rpm?: number;
  status?: BoothStatus;
  rejection_reason?: string | null;
  slot_index?: number | null;
}

export interface BoothUpdate {
  title?: string;
  description?: string | null;
  category?: string | null;
  model_url?: string;
  poster_url?: string;
  interaction_type?: InteractionType;
  spin_axis?: SpinAxis | null;
  default_rpm?: number;
  max_rpm?: number;
  status?: BoothStatus;
  rejection_reason?: string | null;
  slot_index?: number | null;
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      booths: {
        Row: Booth;
        Insert: BoothInsert;
        Update: BoothUpdate;
        Relationships: [
          {
            foreignKeyName: 'booths_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      approve_booth: {
        Args: {
          p_booth_id: string;
          p_requested_slot?: number | null;
        };
        Returns: number;
      };
      reject_booth: {
        Args: {
          p_booth_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      user_role: UserRole;
      interaction_type: InteractionType;
      spin_axis: SpinAxis;
      booth_status: BoothStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}
