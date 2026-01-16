// Mock product data with images and details
export interface Product {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  image: string;
  category: string;
  description: string;
  rating: number;
  reviews: number;
  inStock: boolean;
  colors?: string[];
  sizes?: string[];
  tags?: string[];
}

export const mockProducts: Product[] = [
  {
    id: "1",
    name: "Classic Cotton Tote Bag",
    price: 24.99,
    originalPrice: 34.99,
    image: "",
    category: "bags",
    description:
      "Eco-friendly cotton tote bag perfect for shopping or daily use",
    rating: 4.5,
    reviews: 128,
    inStock: true,
    colors: ["natural", "black", "navy", "gray"],
    sizes: ["One Size"],
    tags: ["sale", "popular"],
  },
  {
    id: "2",
    name: "Canvas Tote Bag",
    price: 29.99,
    image: "",
    category: "bags",
    description: "Durable canvas tote bag with reinforced handles",
    rating: 4.7,
    reviews: 256,
    inStock: true,
    colors: ["beige", "black", "olive", "burgundy"],
    sizes: ["One Size"],
    tags: ["popular"],
  },
  {
    id: "3",
    name: "Classic White T-Shirt",
    price: 19.99,
    image: "",
    category: "shirts",
    description: "Premium quality classic white t-shirt in soft cotton",
    rating: 4.6,
    reviews: 189,
    inStock: true,
    colors: ["white", "cream", "light-gray"],
    sizes: ["XS", "S", "M", "L", "XL", "XXL"],
    tags: [],
  },
  {
    id: "4",
    name: "Graphic T-Shirt",
    price: 27.99,
    originalPrice: 35.99,
    image: "",
    category: "shirts",
    description: "Trendy graphic t-shirt with unique designs",
    rating: 4.8,
    reviews: 94,
    inStock: true,
    colors: ["black", "white", "gray"],
    sizes: ["XS", "S", "M", "L", "XL"],
    tags: ["premium", "sale"],
  },
  {
    id: "5",
    name: "Ceramic Coffee Mug",
    price: 14.99,
    image: "",
    category: "mugs",
    description: "Classic ceramic coffee mug, dishwasher safe",
    rating: 4.4,
    reviews: 312,
    inStock: true,
    colors: ["white", "black", "blue", "red"],
    sizes: ["11oz"],
    tags: ["popular"],
  },
  {
    id: "6",
    name: "Large Tote Bag",
    price: 34.99,
    image: "",
    category: "bags",
    description: "Extra large tote bag with multiple pockets",
    rating: 4.5,
    reviews: 167,
    inStock: true,
    colors: ["tan", "black", "navy", "olive"],
    sizes: ["One Size"],
    tags: ["new"],
  },
  {
    id: "7",
    name: "Vintage T-Shirt",
    price: 24.99,
    originalPrice: 32.99,
    image: "",
    category: "shirts",
    description: "Vintage-style soft cotton t-shirt with distressed look",
    rating: 4.6,
    reviews: 145,
    inStock: true,
    colors: ["cream", "gray", "charcoal", "navy"],
    sizes: ["XS", "S", "M", "L", "XL", "XXL"],
    tags: ["sale"],
  },
  {
    id: "8",
    name: "Travel Mug",
    price: 22.99,
    image: "",
    category: "mugs",
    description: "Insulated stainless steel travel mug, keeps drinks hot/cold",
    rating: 4.3,
    reviews: 98,
    inStock: true,
    colors: ["silver", "black", "blue", "rose-gold"],
    sizes: ["16oz"],
    tags: [],
  },
  {
    id: "9",
    name: "Premium T-Shirt",
    price: 32.99,
    image: "",
    category: "shirts",
    description: "Premium quality t-shirt in ultra-soft fabric",
    rating: 4.4,
    reviews: 223,
    inStock: true,
    colors: ["white", "black", "navy", "green", "red"],
    sizes: ["S", "M", "L", "XL", "XXL"],
    tags: ["popular"],
  },
  {
    id: "10",
    name: "Colorful Ceramic Mug",
    price: 16.99,
    image: "",
    category: "mugs",
    description: "Hand-glazed ceramic mug with vibrant colors",
    rating: 4.7,
    reviews: 156,
    inStock: true,
    colors: ["multicolor", "blue", "green", "coral"],
    sizes: ["12oz"],
    tags: [],
  },
];

export const getProductById = (id: string): Product | undefined => {
  return mockProducts.find((p) => p.id === id);
};

export const getRelatedProducts = (
  currentProductId: string,
  category: string,
  limit: number = 4
): Product[] => {
  return mockProducts
    .filter((p) => p.category === category && p.id !== currentProductId)
    .slice(0, limit);
};

export const getProductsByCategory = (category: string): Product[] => {
  return mockProducts.filter((p) => p.category === category);
};

export const searchProducts = (query: string): Product[] => {
  const lowerQuery = query.toLowerCase();
  return mockProducts.filter(
    (p) =>
      p.name.toLowerCase().includes(lowerQuery) ||
      p.description.toLowerCase().includes(lowerQuery) ||
      p.category.toLowerCase().includes(lowerQuery)
  );
};

export const filterAndSortProducts = (
  products: Product[],
  filters: {
    minPrice?: number;
    maxPrice?: number;
    rating?: number;
    inStockOnly?: boolean;
  },
  sortBy: "price-low" | "price-high" | "popularity" | "newest" = "popularity"
): Product[] => {
  let filtered = [...products];

  // Apply filters
  if (filters.minPrice !== undefined) {
    filtered = filtered.filter((p) => p.price >= (filters.minPrice || 0));
  }
  if (filters.maxPrice !== undefined) {
    filtered = filtered.filter(
      (p) => p.price <= (filters.maxPrice || Infinity)
    );
  }
  if (filters.rating !== undefined) {
    filtered = filtered.filter((p) => p.rating >= (filters.rating || 0));
  }
  if (filters.inStockOnly) {
    filtered = filtered.filter((p) => p.inStock);
  }

  // Apply sorting
  switch (sortBy) {
    case "price-low":
      filtered.sort((a, b) => a.price - b.price);
      break;
    case "price-high":
      filtered.sort((a, b) => b.price - a.price);
      break;
    case "popularity":
      filtered.sort((a, b) => b.reviews - a.reviews);
      break;
    case "newest":
      // In real app, would use created date
      filtered.sort((a, b) => parseInt(b.id) - parseInt(a.id));
      break;
  }

  return filtered;
};
