export type VehicleModeOption = {
  id: number;
  name: string;
};

export type PublicSiteSettings = {
  siteName: string;
  logoUrl: string | null;
  minPrice: number;
  maxPrice: number;
  minMileage: number;
  maxMileage: number;
};
