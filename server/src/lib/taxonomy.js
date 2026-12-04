// Nguồn duy nhất cho mục rao vặt và danh sách thành phố.
// Frontend lấy danh sách này qua GET /api/meta nên chỉ cần sửa ở đây.

export const CATEGORIES = [
  {
    id: 'nha', name: 'Nhà & Phòng', en: 'Housing & Rooms', icon: 'i-home',
    g1: '#e7eefc', g2: '#2b5fd9', g3: '#d4e2fb',
    gp: 'M3 10.5 12 3l9 7.5M5 9.5V20h5v-5.5h4V20h5V9.5',
    subs: [
      { id: 'nha-thue', name: 'Nhà cho thuê', en: 'Houses for rent' },
      { id: 'apt-thue', name: 'Apartment · Condo cho thuê', en: 'Apts & condos for rent' },
      { id: 'phong-thue', name: 'Phòng cho thuê · Ở ghép', en: 'Rooms to share' },
      { id: 'nha-ban', name: 'Nhà bán', en: 'Houses for sale' },
    ],
  },
  {
    id: 'xe', name: 'Xe cộ', en: 'Cars', icon: 'i-car',
    g1: '#eceafd', g2: '#5a46c8', g3: '#dcd8fb',
    gp: 'M5 17h14M3 13.5l1.6-5.2A2 2 0 0 1 6.5 7h11a2 2 0 0 1 1.9 1.3L21 13.5v3.9a.6.6 0 0 1-.6.6h-1.3a.6.6 0 0 1-.6-.6V17H5.5v.4a.6.6 0 0 1-.6.6H3.6a.6.6 0 0 1-.6-.6z',
    subs: [
      { id: 'oto', name: 'Xe bán', en: 'Cars for sale' },
      { id: 'sua-xe', name: 'Sửa xe · Body shop', en: 'Auto repair' },
    ],
  },
  {
    id: 'viec', name: 'Việc làm', en: 'Employment', icon: 'i-briefcase',
    g1: '#fdf0dc', g2: '#a8650a', g3: '#fbe4c4',
    gp: 'M3 7.5h18v12.5H3zM9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3 12.5h18',
    subs: [
      { id: 'viec-nail', name: 'Việc hair · nail', en: 'Hair & nail jobs' },
      { id: 'viec-nhahang', name: 'Việc chợ · nhà hàng', en: 'Restaurant & market jobs' },
      { id: 'viec-xuong', name: 'Việc hãng xưởng', en: 'Manufacturing jobs' },
      { id: 'viec-may', name: 'Việc thợ may', en: 'Sewing jobs' },
      { id: 'viec-vp', name: 'Việc văn phòng', en: 'Office & clerical' },
      { id: 'viec-nha', name: 'Việc nhà · giữ trẻ', en: 'Domestic help & child care' },
      { id: 'viec-khac', name: 'Việc làm khác', en: 'Other jobs' },
    ],
  },
  {
    id: 'dich-vu', name: 'Dịch vụ', en: 'Services', icon: 'i-tools',
    g1: '#dff3ee', g2: '#0b6b52', g3: '#c9eae1',
    gp: 'M14.5 6.5a3.5 3.5 0 1 0 4.2 4.2l-3.2-1-1-3.2zm-1.7 3.9-8 8a1.7 1.7 0 0 0 2.4 2.4l8-8',
    subs: [
      { id: 'sua-nha', name: 'Sửa nhà · Contractor', en: 'Home repair & remodel' },
      { id: 'sua-may', name: 'Sửa máy móc', en: 'Appliance repair' },
      { id: 'don-nha', name: 'Dọn nhà · Moving', en: 'Moving' },
      { id: 'ong-nuoc', name: 'Điện · Ống nước', en: 'Electrical & plumbing' },
      { id: 'lam-vuon', name: 'Làm vườn · Landscaping', en: 'Landscaping' },
      { id: 'giat-tham', name: 'Giặt thảm', en: 'Carpet cleaning' },
      { id: 'bang-hieu', name: 'Bảng hiệu · In ấn', en: 'Signs & banners' },
      { id: 'thue-vu', name: 'Khai thuế · Kế toán', en: 'Tax & accounting' },
      { id: 'day-kem', name: 'Dạy kèm · Luyện thi', en: 'Tutoring' },
      { id: 'suc-khoe', name: 'Sức khoẻ · Thẩm mỹ', en: 'Health & beauty' },
      { id: 'dam-bop', name: 'Đấm bóp · Thư giãn', en: 'Massage & relaxation' },
      { id: 'du-lich', name: 'Du lịch · Vé máy bay', en: 'Travel' },
      { id: 'dich-vu-khac', name: 'Dịch vụ khác', en: 'Other services' },
    ],
  },
  {
    id: 'mua-ban', name: 'Mua bán', en: 'For Sale', icon: 'i-tag',
    g1: '#fdeaee', g2: '#b01230', g3: '#fbd6dd',
    gp: 'M20.5 13.3 13.3 20.5a2 2 0 0 1-2.8 0l-7-7A2 2 0 0 1 3 12.1V5a2 2 0 0 1 2-2h7.1a2 2 0 0 1 1.4.6l7 7a2 2 0 0 1 0 2.7z',
    subs: [
      { id: 'sang-nhuong', name: 'Sang nhượng cơ sở', en: 'Business opportunities' },
      { id: 'dien-tu', name: 'Điện tử · Điện máy', en: 'Electronics & appliances' },
      { id: 'noi-that', name: 'Nội thất · Gia dụng', en: 'Furniture & household' },
      { id: 'ban-khac', name: 'Bán các loại', en: 'Items for sale' },
    ],
  },
  {
    id: 'khac', name: 'Thông báo & Khác', en: 'Announcements & Misc', icon: 'i-megaphone',
    g1: '#eceaf6', g2: '#4b3f8f', g3: '#ddd9ef',
    gp: 'M4 11v3a1 1 0 0 0 1 1h2l10 4V6L7 10H5a1 1 0 0 0-1 1zm3 4v4.5M20 10v4',
    subs: [
      { id: 'nhan-tin', name: 'Nhắn tin · Thông báo', en: 'Announcements' },
      { id: 'tim-nguoi', name: 'Tìm người thân', en: 'Family search' },
      { id: 'com-thang', name: 'Cơm tháng', en: 'Meal delivery' },
      { id: 'tu-vi', name: 'Tử vi · Chiêm tinh', en: 'Psychics & astrology' },
      { id: 'loi-nguyen', name: 'Lời nguyện tôn giáo', en: 'Religious prayers' },
      { id: 'mien-phi', name: 'Đồ miễn phí', en: 'Free stuff' },
      { id: 'linh-tinh', name: 'Linh tinh', en: 'Miscellaneous' },
    ],
  },
];

// Thành phố có đông người Việt tại Hoa Kỳ. Thêm bớt tuỳ nhu cầu.
export const CITIES = [
  'Westminster, CA', 'Garden Grove, CA', 'Santa Ana, CA', 'Anaheim, CA',
  'Fountain Valley, CA', 'Irvine, CA', 'Long Beach, CA', 'Los Angeles, CA',
  'San Diego, CA', 'San Jose, CA', 'Sacramento, CA', 'Oakland, CA',
  'Houston, TX', 'Dallas, TX', 'Arlington, TX', 'Austin, TX',
  'Atlanta, GA', 'Orlando, FL', 'Tampa, FL',
  'Seattle, WA', 'Portland, OR',
  'Falls Church, VA', 'Arlington, VA', 'Philadelphia, PA', 'Boston, MA',
  'New Orleans, LA', 'Charlotte, NC', 'Denver, CO', 'Chicago, IL',
  'Phoenix, AZ', 'Minneapolis, MN',
  'Toàn nước Mỹ',
];

export const PRICE_UNITS = ['', '/tháng', '/tuần', '/ngày', '/giờ', '/suất', '/phòng', '/người', '/lần'];

// Tra cứu nhanh
export const SUB_BY_ID = new Map();
export const GROUP_BY_ID = new Map();
for (const g of CATEGORIES) {
  GROUP_BY_ID.set(g.id, g);
  for (const s of g.subs) SUB_BY_ID.set(s.id, { sub: s, group: g });
}

export const isValidSubCat = (id) => SUB_BY_ID.has(id);
export const isValidCity = (name) => CITIES.includes(name);

/** Trả về danh sách mã mục con thuộc một mục (nhận cả mã nhóm và mã mục con). */
export function expandCat(id) {
  if (!id) return null;
  if (SUB_BY_ID.has(id)) return [id];
  const g = GROUP_BY_ID.get(id);
  return g ? g.subs.map((s) => s.id) : null;
}
