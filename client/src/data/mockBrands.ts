export interface Brand {
  id: number;
  name: string;
  logo: string;
  url: string;
}

export const mockBrands: Brand[] = [
  {
    id: 1,
    name: "Lazada",
    logo: "/lazada.png",
    url: "https://www.lazada.com.ph/shop/kst-merchandising/?spm=a2o4l.pdp_revamp.seller.1.13fa33a7l0Oi2R&itemId=3446115601&channelSource=pdp",
  },
  {
    id: 2,
    name: "Shopee",
    logo: "/shopee.png",
    url: "https://shopee.ph/kst_merchandising?entryPoint=ShopBySearch&searchKeyword=kst%20merchandising",
  },
];


