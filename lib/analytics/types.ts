export type AnalyticsItem = {
  productId: string;
  name: string;
  price: number;
  quantity?: number;
};

export type PurchasePayload = {
  eventId: string;
  facebookCapiSent?: boolean;
  value: number;
  items: AnalyticsItem[];
};
