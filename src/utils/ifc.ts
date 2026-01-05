import type { ElementProperties, PropertySet } from '../types/bim';

/**
 * Mock IFC property data for development
 * In production, this would be replaced with actual IFC.js property extraction
 */
export function getMockProperties(expressID: number): ElementProperties {
  const mockPropertySets: PropertySet[] = [
    {
      name: 'Pset_WallCommon',
      properties: [
        { name: 'Reference', value: `WALL-${expressID}`, type: 'IfcLabel' },
        { name: 'IsExternal', value: true, type: 'IfcBoolean' },
        { name: 'LoadBearing', value: true, type: 'IfcBoolean' },
        { name: 'FireRating', value: 'R90', type: 'IfcLabel' },
        { name: 'ThermalTransmittance', value: 0.35, type: 'IfcReal' },
      ],
    },
    {
      name: 'Pset_QuantityTakeOff',
      properties: [
        { name: 'GrossArea', value: 25.5, type: 'IfcAreaMeasure' },
        { name: 'NetArea', value: 22.3, type: 'IfcAreaMeasure' },
        { name: 'Height', value: 3000, type: 'IfcLengthMeasure' },
        { name: 'Width', value: 200, type: 'IfcLengthMeasure' },
      ],
    },
    {
      name: 'BaseQuantities',
      properties: [
        { name: 'Volume', value: 6.75, type: 'IfcVolumeMeasure' },
        { name: 'Weight', value: 15200, type: 'IfcMassMeasure' },
      ],
    },
  ];

  return {
    expressID,
    type: 'IfcWall',
    name: `Wall ${expressID}`,
    globalId: `3xG${expressID}ABC123DEF456`,
    propertySets: mockPropertySets,
  };
}

/**
 * Get element type name from IFC type code
 */
export function getIfcTypeName(typeCode: number): string {
  const typeMap: Record<number, string> = {
    4: 'IfcProject',
    103: 'IfcSite',
    3687474564: 'IfcBuilding',
    3124254112: 'IfcBuildingStorey',
    3512223829: 'IfcWallStandardCase',
    2391406946: 'IfcWall',
    3856911033: 'IfcColumn',
    2082059205: 'IfcBeam',
    4105962743: 'IfcSlab',
    395920057: 'IfcDoor',
    3304561284: 'IfcWindow',
    4031249490: 'IfcSpace',
    3588315303: 'IfcRoof',
    1095909175: 'IfcStair',
    900683007: 'IfcFlowSegment',
    1529196076: 'IfcRailing',
  };
  return typeMap[typeCode] || `IfcElement_${typeCode}`;
}

/**
 * Format property value for display
 */
export function formatPropertyValue(
  value: string | number | boolean,
  type: string
): string {
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  
  if (typeof value === 'number') {
    if (type.includes('Measure')) {
      return value.toFixed(2);
    }
    return value.toString();
  }
  
  return value;
}
