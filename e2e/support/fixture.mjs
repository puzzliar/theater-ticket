// E2E用の公演データ(架空)。Supabaseスタブの初期状態。
export const ORG_ID = "a0000000-0000-4000-8000-000000000001";
export const EVENT_ID = "e2e00000-0000-4000-8000-000000000001";
export const STAGE_ID = "e2e00000-0000-4000-8000-000000000002";
const AREA_RESERVED = "e2e00000-0000-4000-8000-000000000010";
const AREA_FREE = "e2e00000-0000-4000-8000-000000000011";
const SC_RESERVED = "e2e00000-0000-4000-8000-000000000020";
const SC_FREE = "e2e00000-0000-4000-8000-000000000021";

// 関係者アカウント(架空)。パスワードは全員共通
export const STAFF_PASSWORD = "e2e-password-1234";
export const AUTH_USERS = [
  { id: "e2e00000-0000-4000-8000-0000000000a1", email: "admin@example.test", role: "admin", display_name: "E2E管理者" },
  { id: "e2e00000-0000-4000-8000-0000000000c1", email: "cast@example.test", role: "cast", display_name: "テスト役者" },
  { id: "e2e00000-0000-4000-8000-0000000000f1", email: "staff@example.test", role: "staff", display_name: "E2E受付" },
];

const startsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

const seats = [];
for (const [y, row] of ["A", "B"].entries()) {
  for (let n = 1; n <= 4; n++) {
    seats.push({
      id: `e2e00000-0000-4000-8000-0000000001${y}${n}`,
      org_id: ORG_ID,
      area_id: AREA_RESERVED,
      row_label: row,
      seat_number: n,
      pos_x: n - 1,
      pos_y: y,
      block_group: 0,
      is_active: true,
    });
  }
}

export const FIXTURE = {
  tables: {
    tk_events: [
      {
        id: EVENT_ID,
        org_id: ORG_ID,
        name: "E2E公演『テストの夜』",
        description: "",
        venue_name: "E2Eシアター",
        is_published: true,
      },
    ],
    tk_stages: [
      {
        id: STAGE_ID,
        org_id: ORG_ID,
        event_id: EVENT_ID,
        name: "初日",
        starts_at: startsAt,
        doors_open_at: null,
        sales_starts_at: null,
        sales_ends_at: null,
      },
    ],
    tk_areas: [
      { id: AREA_RESERVED, org_id: ORG_ID, event_id: EVENT_ID, name: "指定席エリア", kind: "reserved", free_capacity: null },
      { id: AREA_FREE, org_id: ORG_ID, event_id: EVENT_ID, name: "自由席エリア", kind: "free", free_capacity: 10 },
    ],
    tk_seat_classes: [
      { id: SC_RESERVED, org_id: ORG_ID, event_id: EVENT_ID, area_id: AREA_RESERVED, name: "指定席", price: 4000 },
      { id: SC_FREE, org_id: ORG_ID, event_id: EVENT_ID, area_id: AREA_FREE, name: "自由席", price: 3500 },
    ],
    tk_ticket_types: [
      {
        id: "e2e00000-0000-4000-8000-000000000030",
        org_id: ORG_ID,
        seat_class_id: SC_RESERVED,
        name: "一般",
        price: 4000,
        sales_channel: ["online", "guest"],
        is_active: true,
      },
      {
        id: "e2e00000-0000-4000-8000-000000000031",
        org_id: ORG_ID,
        seat_class_id: SC_FREE,
        name: "一般",
        price: 3500,
        sales_channel: ["online", "guest"],
        is_active: true,
      },
    ],
    tk_casts: [
      {
        id: "e2e00000-0000-4000-8000-000000000040",
        org_id: ORG_ID,
        event_id: EVENT_ID,
        name: "テスト役者",
        slug: "tester",
        user_id: "e2e00000-0000-4000-8000-0000000000c1",
      },
    ],
    tk_stage_area_stock: [
      { stage_id: STAGE_ID, area_id: AREA_FREE, org_id: ORG_ID, capacity: 10, remaining: 10, next_entry_number: 1 },
    ],
    tk_seats: seats,
    tk_guarantee_rules: [],
    tk_app_users: AUTH_USERS.map((u) => ({ user_id: u.id, org_id: ORG_ID, role: u.role, display_name: u.display_name })),
    tk_guest_reservations: [],
    tk_audit_logs: [],
    tk_orders: [],
    tk_order_items: [],
    tk_seat_holds: [],
    tk_tickets: [],
    tk_payments: [],
  },
};
