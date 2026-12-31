export type VehicleOwner = {
  id: number;
  name: string | null;
  dealership: string;
  phone?: string;
};

export type VehicleListing = {
  id: number;
  uid: string;
  serialNumber?: number;
  brand: string;
  model: string;
  color: string;
  year: number;
  engineCc: number;
  auctionGrade: string;
  chassisNumber: string;
  price: number;
  mileage: number;
  modeId: number | null;
  mode: { id: number; name: string } | null;
  description?: string;
  images: string[];
  originalImages: string[];
  showroom: string;
  contactOwner?: "ME" | "OTHER";
  privateOwnerPhone?: string | null;
  auctionSheets: string[];
  auctionSheetOriginals: string[];
  ownerId: number | null;
  isSold?: boolean;
  isRemoved?: boolean;
  isPublic?: boolean;
  owner?: VehicleOwner | null;
  soldBy?: VehicleOwner | null;
};

export type VehicleFilters = {
  query: string;
  minPrice: number | null;
  maxPrice: number | null;
  minMileage: number | null;
  maxMileage: number | null;
  modeIds: number[];
  sort: {
    field: "price" | "mileage";
    direction: "asc" | "desc";
  } | null;
};
