/**
 * PSGC (Philippine Standard Geographic Code) API Service
 * Uses the official PSGC GitLab API for hierarchical Philippine address data.
 * @see https://psgc.gitlab.io/api/
 */

const PSGC_BASE_URL = "https://psgc.gitlab.io/api";

export interface PsgcRegion {
  code: string;
  name: string;
  regionName: string;
  islandGroupCode: string;
  psgc10DigitCode: string;
}

export interface PsgcProvince {
  code: string;
  name: string;
  regionCode: string;
  islandGroupCode: string;
  psgc10DigitCode: string;
}

export interface PsgcCityMunicipality {
  code: string;
  name: string;
  oldName: string;
  isCapital: boolean;
  isCity: boolean;
  isMunicipality: boolean;
  provinceCode: string | false;
  districtCode: string | false;
  regionCode: string;
  islandGroupCode: string;
  psgc10DigitCode: string;
}

export interface PsgcBarangay {
  code: string;
  name: string;
  oldName: string;
  subMunicipalityCode: string | false;
  cityCode: string | false;
  municipalityCode: string | false;
  districtCode: string | false;
  provinceCode: string | false;
  regionCode: string;
  islandGroupCode: string;
  psgc10DigitCode: string;
}

// NCR region code — has no provinces, only districts/cities directly
const NCR_CODE = "130000000";

export function isNCR(regionCode: string): boolean {
  return regionCode === NCR_CODE;
}

export async function getRegions(): Promise<PsgcRegion[]> {
  const res = await fetch(`${PSGC_BASE_URL}/regions.json`);
  if (!res.ok) throw new Error("Failed to fetch regions");
  return res.json();
}

export async function getProvinces(regionCode: string): Promise<PsgcProvince[]> {
  const res = await fetch(
    `${PSGC_BASE_URL}/regions/${regionCode}/provinces.json`
  );
  if (!res.ok) throw new Error("Failed to fetch provinces");
  return res.json();
}

export async function getCitiesMunicipalities(
  provinceCode: string
): Promise<PsgcCityMunicipality[]> {
  const res = await fetch(
    `${PSGC_BASE_URL}/provinces/${provinceCode}/cities-municipalities.json`
  );
  if (!res.ok) throw new Error("Failed to fetch cities/municipalities");
  return res.json();
}

/**
 * For NCR (no provinces), fetch cities directly under the region.
 */
export async function getCitiesByRegion(
  regionCode: string
): Promise<PsgcCityMunicipality[]> {
  const res = await fetch(
    `${PSGC_BASE_URL}/regions/${regionCode}/cities-municipalities.json`
  );
  if (!res.ok) throw new Error("Failed to fetch cities by region");
  return res.json();
}

export async function getBarangays(
  cityMunicipalityCode: string
): Promise<PsgcBarangay[]> {
  const res = await fetch(
    `${PSGC_BASE_URL}/cities-municipalities/${cityMunicipalityCode}/barangays.json`
  );
  if (!res.ok) throw new Error("Failed to fetch barangays");
  return res.json();
}
