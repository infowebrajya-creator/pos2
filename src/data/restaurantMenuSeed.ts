import type { Product, FoodType, KitchenStation } from '../types';

interface MenuSeedItem {
  sku: string;
  name: string;
  category: string;
  price: number;
  foodType: FoodType;
  station: KitchenStation;
}

const MENU_ITEMS: MenuSeedItem[] = [
  // Starters (10)
  { sku: 'STR-01', name: 'Paneer Tikka', category: 'STARTERS', price: 240, foodType: 'veg', station: 'Tandoor' },
  { sku: 'STR-02', name: 'Crispy Corn', category: 'STARTERS', price: 180, foodType: 'veg', station: 'Kitchen' },
  { sku: 'STR-03', name: 'Hara Bhara Kabab', category: 'STARTERS', price: 190, foodType: 'veg', station: 'Tandoor' },
  { sku: 'STR-04', name: 'Veg Manchurian Dry', category: 'STARTERS', price: 185, foodType: 'veg', station: 'Kitchen' },
  { sku: 'STR-05', name: 'Chilli Paneer Dry', category: 'STARTERS', price: 230, foodType: 'veg', station: 'Kitchen' },
  { sku: 'STR-06', name: 'Veg Spring Roll', category: 'STARTERS', price: 160, foodType: 'veg', station: 'Kitchen' },
  { sku: 'STR-07', name: 'Chicken Tikka', category: 'STARTERS', price: 290, foodType: 'non_veg', station: 'Tandoor' },
  { sku: 'STR-08', name: 'Tandoori Chicken Half', category: 'STARTERS', price: 280, foodType: 'non_veg', station: 'Tandoor' },
  { sku: 'STR-09', name: 'Chicken Lollipop', category: 'STARTERS', price: 260, foodType: 'non_veg', station: 'Kitchen' },
  { sku: 'STR-10', name: 'Masala Papad', category: 'STARTERS', price: 50, foodType: 'veg', station: 'Kitchen' },

  // Main Course (12)
  { sku: 'MAIN-01', name: 'Paneer Butter Masala', category: 'MAIN COURSE', price: 260, foodType: 'veg', station: 'Kitchen' },
  { sku: 'MAIN-02', name: 'Kadai Paneer', category: 'MAIN COURSE', price: 255, foodType: 'veg', station: 'Kitchen' },
  { sku: 'MAIN-03', name: 'Palak Paneer', category: 'MAIN COURSE', price: 245, foodType: 'veg', station: 'Kitchen' },
  { sku: 'MAIN-04', name: 'Dal Tadka', category: 'MAIN COURSE', price: 175, foodType: 'veg', station: 'Kitchen' },
  { sku: 'MAIN-05', name: 'Dal Makhani', category: 'MAIN COURSE', price: 220, foodType: 'veg', station: 'Kitchen' },
  { sku: 'MAIN-06', name: 'Mix Veg Curry', category: 'MAIN COURSE', price: 210, foodType: 'veg', station: 'Kitchen' },
  { sku: 'MAIN-07', name: 'Malai Kofta', category: 'MAIN COURSE', price: 250, foodType: 'veg', station: 'Kitchen' },
  { sku: 'MAIN-08', name: 'Chana Masala', category: 'MAIN COURSE', price: 185, foodType: 'veg', station: 'Kitchen' },
  { sku: 'MAIN-09', name: 'Butter Chicken', category: 'MAIN COURSE', price: 320, foodType: 'non_veg', station: 'Kitchen' },
  { sku: 'MAIN-10', name: 'Chicken Curry', category: 'MAIN COURSE', price: 290, foodType: 'non_veg', station: 'Kitchen' },
  { sku: 'MAIN-11', name: 'Mutton Rogan Josh', category: 'MAIN COURSE', price: 380, foodType: 'non_veg', station: 'Kitchen' },
  { sku: 'MAIN-12', name: 'Egg Curry', category: 'MAIN COURSE', price: 200, foodType: 'egg', station: 'Kitchen' },

  // Breads (8)
  { sku: 'BRD-01', name: 'Tandoori Roti', category: 'BREADS', price: 25, foodType: 'veg', station: 'Tandoor' },
  { sku: 'BRD-02', name: 'Butter Tandoori Roti', category: 'BREADS', price: 35, foodType: 'veg', station: 'Tandoor' },
  { sku: 'BRD-03', name: 'Plain Naan', category: 'BREADS', price: 45, foodType: 'veg', station: 'Tandoor' },
  { sku: 'BRD-04', name: 'Butter Naan', category: 'BREADS', price: 55, foodType: 'veg', station: 'Tandoor' },
  { sku: 'BRD-05', name: 'Garlic Naan', category: 'BREADS', price: 70, foodType: 'veg', station: 'Tandoor' },
  { sku: 'BRD-06', name: 'Laccha Paratha', category: 'BREADS', price: 55, foodType: 'veg', station: 'Tandoor' },
  { sku: 'BRD-07', name: 'Aloo Paratha', category: 'BREADS', price: 75, foodType: 'veg', station: 'Tandoor' },
  { sku: 'BRD-08', name: 'Stuffed Kulcha', category: 'BREADS', price: 80, foodType: 'veg', station: 'Tandoor' },

  // Rice & Biryani (6)
  { sku: 'RICE-01', name: 'Steamed Rice', category: 'RICE & BIRYANI', price: 110, foodType: 'veg', station: 'Kitchen' },
  { sku: 'RICE-02', name: 'Jeera Rice', category: 'RICE & BIRYANI', price: 140, foodType: 'veg', station: 'Kitchen' },
  { sku: 'RICE-03', name: 'Veg Pulao', category: 'RICE & BIRYANI', price: 170, foodType: 'veg', station: 'Kitchen' },
  { sku: 'RICE-04', name: 'Veg Dum Biryani', category: 'RICE & BIRYANI', price: 220, foodType: 'veg', station: 'Kitchen' },
  { sku: 'RICE-05', name: 'Chicken Dum Biryani', category: 'RICE & BIRYANI', price: 280, foodType: 'non_veg', station: 'Kitchen' },
  { sku: 'RICE-06', name: 'Mutton Biryani', category: 'RICE & BIRYANI', price: 350, foodType: 'non_veg', station: 'Kitchen' },

  // Chinese (5)
  { sku: 'CHN-01', name: 'Veg Hakka Noodles', category: 'CHINESE', price: 170, foodType: 'veg', station: 'Kitchen' },
  { sku: 'CHN-02', name: 'Veg Fried Rice', category: 'CHINESE', price: 165, foodType: 'veg', station: 'Kitchen' },
  { sku: 'CHN-03', name: 'Schezwan Noodles', category: 'CHINESE', price: 185, foodType: 'veg', station: 'Kitchen' },
  { sku: 'CHN-04', name: 'Chicken Fried Rice', category: 'CHINESE', price: 210, foodType: 'non_veg', station: 'Kitchen' },
  { sku: 'CHN-05', name: 'Chilli Chicken Gravy', category: 'CHINESE', price: 250, foodType: 'non_veg', station: 'Kitchen' },

  // Beverages (5)
  { sku: 'BEV-01', name: 'Mineral Water 1L', category: 'BEVERAGES', price: 20, foodType: 'beverage', station: 'Beverage' },
  { sku: 'BEV-02', name: 'Fresh Lime Soda', category: 'BEVERAGES', price: 60, foodType: 'beverage', station: 'Beverage' },
  { sku: 'BEV-03', name: 'Sweet Lassi', category: 'BEVERAGES', price: 80, foodType: 'beverage', station: 'Beverage' },
  { sku: 'BEV-04', name: 'Cold Coffee', category: 'BEVERAGES', price: 110, foodType: 'beverage', station: 'Beverage' },
  { sku: 'BEV-05', name: 'Masala Chai', category: 'BEVERAGES', price: 30, foodType: 'beverage', station: 'Beverage' },

  // Desserts (4)
  { sku: 'DES-01', name: 'Gulab Jamun (2 Pcs)', category: 'DESSERTS', price: 70, foodType: 'veg', station: 'Dessert' },
  { sku: 'DES-02', name: 'Rasmalai (2 Pcs)', category: 'DESSERTS', price: 95, foodType: 'veg', station: 'Dessert' },
  { sku: 'DES-03', name: 'Vanilla Ice Cream', category: 'DESSERTS', price: 80, foodType: 'veg', station: 'Dessert' },
  { sku: 'DES-04', name: 'Brownie with Ice Cream', category: 'DESSERTS', price: 150, foodType: 'veg', station: 'Dessert' },
];

export function getFoodCategoryVisual(category?: string): { emoji: string; gradient: string } {
  const c = (category || '').toUpperCase();
  if (c.includes('STARTER')) return { emoji: '🍢', gradient: 'from-amber-100 via-orange-50 to-amber-200' };
  if (c.includes('MAIN')) return { emoji: '🍛', gradient: 'from-orange-100 via-amber-50 to-rose-100' };
  if (c.includes('BREAD')) return { emoji: '🫓', gradient: 'from-yellow-100 via-amber-50 to-orange-100' };
  if (c.includes('RICE') || c.includes('BIRYANI')) return { emoji: '🍚', gradient: 'from-amber-100 via-yellow-50 to-lime-100' };
  if (c.includes('CHINESE')) return { emoji: '🍜', gradient: 'from-rose-100 via-orange-50 to-amber-100' };
  if (c.includes('BEVERAGE')) return { emoji: '🥤', gradient: 'from-sky-100 via-cyan-50 to-blue-100' };
  if (c.includes('DESSERT')) return { emoji: '🍮', gradient: 'from-pink-100 via-rose-50 to-amber-100' };
  return { emoji: '🍽️', gradient: 'from-slate-100 via-slate-50 to-amber-50' };
}

export function buildRestaurantMenuSeed(): Product[] {
  const now = new Date().toISOString();
  return MENU_ITEMS.map((item, idx) => ({
    id: `menu_seed_${String(idx + 1).padStart(2, '0')}`,
    sku: item.sku,
    barcode: '',
    name: item.name.toUpperCase(),
    category: item.category,
    packInfo: '1 Plate',
    unit: 'Plate',
    mrp: item.price,
    purchaseRate: Math.round(item.price * 0.45),
    saleRate: item.price,
    hsnCode: '996331',
    gstRate: 5,
    taxType: 'inclusive',
    stockQty: 999,
    minStockLevel: 10,
    isActive: true,
    foodType: item.foodType,
    kitchenStation: item.station,
    createdAt: now,
    updatedAt: now,
    synced: false
  }));
}
