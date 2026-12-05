export type UserRole = 'admin';
export type InteractionType = 'static' | 'axis_spin' | 'animation_clip';
export type SpinAxis = 'x' | 'y' | 'z';
export type BoothStatus = 'draft' | 'published';

export type CategorySlug =
  | 'thaumatrope'
  | 'zoetrope'
  | 'flipbook-kineograph'
  | 'praxinoscope'
  | 'zoopraxiscope'
  | 'phenakistoscope';

export type Category = {
  id: string;
  slug: CategorySlug;
  name: string;
  sort_order: number;
  created_at: string;
};

export type CategoryInsert = {
  id?: string;
  slug: CategorySlug;
  name: string;
  sort_order: number;
  created_at?: string;
};

export type CategoryUpdate = {
  slug?: CategorySlug;
  name?: string;
  sort_order?: number;
};

export type CategoryRef = Pick<Category, 'id' | 'slug' | 'name'>;

export type Profile = {
  id: string;
  display_name: string;
  role: UserRole;
  created_at: string;
};

export type ProfileInsert = {
  id: string;
  display_name: string;
  role: UserRole;
  created_at?: string;
};

export type ProfileUpdate = {
  display_name?: string;
  role?: UserRole;
};

export type Booth = {
  id: string;
  owner_id: string | null;
  title: string;
  description: string;
  category_id: string;
  model_url: string;
  poster_url: string;
  interaction_type: InteractionType;
  spin_axis: SpinAxis | null;
  default_rpm: number;
  max_rpm: number;
  status: BoothStatus;
  slot_index: number;
  created_at: string;
  updated_at: string;
};

export type BoothWithCategory = Booth & {
  category: CategoryRef | null;
};

export type BoothInsert = {
  id?: string;
  owner_id?: string | null;
  title: string;
  description: string;
  category_id: string;
  model_url: string;
  poster_url: string;
  interaction_type?: InteractionType;
  spin_axis?: SpinAxis | null;
  default_rpm?: number;
  max_rpm?: number;
  status?: BoothStatus;
  slot_index: number;
};

export type BoothUpdate = {
  owner_id?: string | null;
  title?: string;
  description?: string;
  category_id?: string;
  model_url?: string;
  poster_url?: string;
  interaction_type?: InteractionType;
  spin_axis?: SpinAxis | null;
  default_rpm?: number;
  max_rpm?: number;
  status?: BoothStatus;
  slot_index?: number;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      categories: {
        Row: Category;
        Insert: CategoryInsert;
        Update: CategoryUpdate;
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
          {
            foreignKeyName: 'booths_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      // Seat locks (migration 0005_seat_locks.sql). Clients reach the table only through these.
      request_seat: {
        Args: { p_room_id: string; p_seat_id: string; p_player_id: string };
        Returns: unknown;
      };
      heartbeat_seat: {
        Args: { p_room_id: string; p_seat_id: string; p_player_id: string };
        Returns: boolean;
      };
      release_seat: {
        Args: { p_room_id: string; p_player_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      user_role: UserRole;
      interaction_type: InteractionType;
      spin_axis: SpinAxis;
      booth_status: BoothStatus;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
