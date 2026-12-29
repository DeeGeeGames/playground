import type { Country } from './geography';

// U.S. Department of State, Large Scale International Boundaries v11.4
// (24 Feb 2025, https://data.geodata.state.gov/LSIB.zip). One undirected
// pair per shared boundary or line of separation between playable areas.
// These 325 pairs also share edges in the corresponding World Polygons.
export const borders: readonly (readonly [Country, Country])[] = [
	// Africa
	['AO', 'CD'], ['AO', 'CG'], ['AO', 'NA'], ['AO', 'ZM'], ['BF', 'BJ'], ['BF', 'CI'],
	['BF', 'GH'], ['BF', 'ML'], ['BF', 'NE'], ['BF', 'TG'], ['BI', 'CD'], ['BI', 'RW'],
	['BI', 'TZ'], ['BJ', 'NE'], ['BJ', 'NG'], ['BJ', 'TG'], ['BW', 'NA'], ['BW', 'ZA'],
	['BW', 'ZM'], ['BW', 'ZW'], ['CD', 'CF'], ['CD', 'CG'], ['CD', 'RW'], ['CD', 'SS'],
	['CD', 'TZ'], ['CD', 'UG'], ['CD', 'ZM'], ['CF', 'CG'], ['CF', 'CM'], ['CF', 'SD'],
	['CF', 'SS'], ['CF', 'TD'], ['CG', 'CM'], ['CG', 'GA'], ['CI', 'GH'], ['CI', 'GN'],
	['CI', 'LR'], ['CI', 'ML'], ['CM', 'GA'], ['CM', 'GQ'], ['CM', 'NG'], ['CM', 'TD'],
	['DJ', 'ER'], ['DJ', 'ET'], ['DJ', 'SO'], ['DZ', 'LY'], ['DZ', 'MA'], ['DZ', 'ML'],
	['DZ', 'MR'], ['DZ', 'NE'], ['DZ', 'TN'], ['EG', 'LY'], ['EG', 'SD'], ['ER', 'ET'],
	['ER', 'SD'], ['ET', 'KE'], ['ET', 'SD'], ['ET', 'SO'], ['ET', 'SS'], ['GA', 'GQ'],
	['GH', 'TG'], ['GM', 'SN'], ['GN', 'GW'], ['GN', 'LR'], ['GN', 'ML'], ['GN', 'SL'],
	['GN', 'SN'], ['GW', 'SN'], ['KE', 'SO'], ['KE', 'SS'], ['KE', 'TZ'], ['KE', 'UG'],
	['LR', 'SL'], ['LS', 'ZA'], ['LY', 'NE'], ['LY', 'SD'], ['LY', 'TD'], ['LY', 'TN'],
	['MA', 'MR'], ['ML', 'MR'], ['ML', 'NE'], ['ML', 'SN'], ['MR', 'SN'], ['MW', 'MZ'],
	['MW', 'TZ'], ['MW', 'ZM'], ['MZ', 'SZ'], ['MZ', 'TZ'], ['MZ', 'ZA'], ['MZ', 'ZM'],
	['MZ', 'ZW'], ['NA', 'ZA'], ['NA', 'ZM'], ['NE', 'NG'], ['NE', 'TD'], ['NG', 'TD'],
	['RW', 'TZ'], ['RW', 'UG'], ['SD', 'SS'], ['SD', 'TD'], ['SS', 'UG'], ['SZ', 'ZA'],
	['TZ', 'UG'], ['TZ', 'ZM'], ['ZA', 'ZW'], ['ZM', 'ZW'],
	// Asia
	['AE', 'OM'], ['AE', 'SA'], ['AF', 'CN'], ['AF', 'IR'], ['AF', 'PK'], ['AF', 'TJ'],
	['AF', 'TM'], ['AF', 'UZ'], ['AM', 'AZ'], ['AM', 'GE'], ['AM', 'IR'], ['AM', 'TR'],
	['AZ', 'GE'], ['AZ', 'IR'], ['AZ', 'TR'], ['BD', 'IN'], ['BD', 'MM'], ['BN', 'MY'],
	['BT', 'CN'], ['BT', 'IN'], ['CN', 'HK'], ['CN', 'IN'], ['CN', 'KG'], ['CN', 'KP'],
	['CN', 'KZ'], ['CN', 'LA'], ['CN', 'MM'], ['CN', 'MN'], ['CN', 'MO'], ['CN', 'NP'],
	['CN', 'PK'], ['CN', 'TJ'], ['CN', 'VN'], ['CY', 'QZ'], ['CY', 'XD'], ['GE', 'TR'],
	['ID', 'MY'], ['ID', 'TL'], ['IL', 'JO'], ['IL', 'LB'], ['IL', 'SY'], ['IL', 'XG'],
	['IL', 'XW'], ['IN', 'MM'], ['IN', 'NP'], ['IN', 'PK'], ['IQ', 'IR'], ['IQ', 'JO'],
	['IQ', 'KW'], ['IQ', 'SA'], ['IQ', 'SY'], ['IQ', 'TR'], ['IR', 'PK'], ['IR', 'TM'],
	['IR', 'TR'], ['JO', 'SA'], ['JO', 'SY'], ['JO', 'XW'], ['KG', 'KZ'], ['KG', 'TJ'],
	['KG', 'UZ'], ['KH', 'LA'], ['KH', 'TH'], ['KH', 'VN'], ['KP', 'KR'], ['KW', 'SA'],
	['KZ', 'TM'], ['KZ', 'UZ'], ['LA', 'MM'], ['LA', 'TH'], ['LA', 'VN'], ['LB', 'SY'],
	['MM', 'TH'], ['MY', 'TH'], ['OM', 'SA'], ['OM', 'YE'], ['QA', 'SA'], ['SA', 'YE'],
	['SY', 'TR'], ['TJ', 'UZ'], ['TM', 'UZ'],
	// Europe
	['AD', 'ES'], ['AD', 'FR'], ['AL', 'GR'], ['AL', 'ME'], ['AL', 'MK'], ['AL', 'XK'],
	['AT', 'CH'], ['AT', 'CZ'], ['AT', 'DE'], ['AT', 'HU'], ['AT', 'IT'], ['AT', 'LI'],
	['AT', 'SI'], ['AT', 'SK'], ['BA', 'HR'], ['BA', 'ME'], ['BA', 'RS'], ['BE', 'DE'],
	['BE', 'FR'], ['BE', 'LU'], ['BE', 'NL'], ['BG', 'GR'], ['BG', 'MK'], ['BG', 'RO'],
	['BG', 'RS'], ['BY', 'LT'], ['BY', 'LV'], ['BY', 'PL'], ['BY', 'RU'], ['BY', 'UA'],
	['CH', 'DE'], ['CH', 'FR'], ['CH', 'IT'], ['CH', 'LI'], ['CZ', 'DE'], ['CZ', 'PL'],
	['CZ', 'SK'], ['DE', 'DK'], ['DE', 'FR'], ['DE', 'LU'], ['DE', 'NL'], ['DE', 'PL'],
	['EE', 'LV'], ['EE', 'RU'], ['ES', 'FR'], ['ES', 'GI'], ['ES', 'PT'], ['FI', 'NO'],
	['FI', 'RU'], ['FI', 'SE'], ['FR', 'IT'], ['FR', 'LU'], ['FR', 'MC'], ['GB', 'IE'],
	['GR', 'MK'], ['HR', 'HU'], ['HR', 'ME'], ['HR', 'RS'], ['HR', 'SI'], ['HU', 'RO'],
	['HU', 'RS'], ['HU', 'SI'], ['HU', 'SK'], ['HU', 'UA'], ['IT', 'SI'], ['IT', 'SM'],
	['IT', 'VA'], ['LT', 'LV'], ['LT', 'PL'], ['LT', 'RU'], ['LV', 'RU'], ['MD', 'RO'],
	['MD', 'UA'], ['ME', 'RS'], ['ME', 'XK'], ['MK', 'RS'], ['MK', 'XK'], ['NO', 'RU'],
	['NO', 'SE'], ['PL', 'RU'], ['PL', 'SK'], ['PL', 'UA'], ['RO', 'RS'], ['RO', 'UA'],
	['RS', 'XK'], ['RU', 'UA'], ['SK', 'UA'],
	// North America
	['BZ', 'GT'], ['BZ', 'MX'], ['CA', 'US'], ['CR', 'NI'], ['CR', 'PA'], ['DO', 'HT'],
	['GT', 'HN'], ['GT', 'MX'], ['GT', 'SV'], ['HN', 'NI'], ['HN', 'SV'], ['MF', 'SX'],
	['MX', 'US'],
	// South America
	['AR', 'BO'], ['AR', 'BR'], ['AR', 'CL'], ['AR', 'PY'], ['AR', 'UY'], ['BO', 'BR'],
	['BO', 'CL'], ['BO', 'PE'], ['BO', 'PY'], ['BR', 'CO'], ['BR', 'GF'], ['BR', 'GY'],
	['BR', 'PE'], ['BR', 'PY'], ['BR', 'SR'], ['BR', 'UY'], ['BR', 'VE'], ['CL', 'PE'],
	['CO', 'EC'], ['CO', 'PE'], ['CO', 'VE'], ['EC', 'PE'], ['GF', 'SR'], ['GY', 'SR'],
	['GY', 'VE'],
	// Between continents
	['AZ', 'RU'], ['BG', 'TR'], ['CN', 'RU'], ['CO', 'PA'], ['EG', 'IL'], ['EG', 'XG'],
	['ES', 'MA'], ['GE', 'RU'], ['GR', 'TR'], ['ID', 'PG'], ['KP', 'RU'], ['KZ', 'RU'],
	['MN', 'RU'],
];

// Game routes let the reserve and infestation reach islands and stations.
// Each pair of continents without a common border gets one crossing.
export const links: readonly (readonly [Country, Country])[] = [
	// Causeways and bridges
	['BH', 'SA'], ['MY', 'SG'], ['DK', 'SE'],
	// Africa
	['SN', 'CV'], ['CV', 'MR'], ['CM', 'ST'], ['ST', 'GA'], ['AO', 'SH'], ['SH', 'NA'],
	['ZA', 'BV'], ['TZ', 'KM'], ['KM', 'YT'], ['YT', 'MG'], ['MG', 'MZ'], ['KE', 'SC'],
	['SC', 'MU'], ['MU', 'RE'], ['RE', 'MG'], ['SC', 'KM'], ['RE', 'TF'],
	// Antarctic stations
	['PAL', 'ROT'], ['ROT', 'BEL'], ['BEL', 'HAL'], ['HAL', 'NEU'], ['NEU', 'TRO'], ['TRO', 'MAI'],
	['MAI', 'SYO'], ['SYO', 'MAW'], ['MAW', 'DAV'], ['DAV', 'CAS'], ['CAS', 'DDU'], ['DDU', 'MCM'],
	['ROT', 'SPO'], ['SPO', 'BEL'], ['HAL', 'TRO'], ['NEU', 'MAI'], ['MAW', 'VOS'], ['VOS', 'DAV'],
	['CAS', 'CON'], ['CON', 'DDU'], ['CON', 'VOS'], ['VOS', 'SPO'], ['SPO', 'MCM'], ['VOS', 'MCM'],
	// Asia
	['TR', 'CY'], ['CY', 'LB'], ['HK', 'MO'], ['IN', 'LK'], ['LK', 'MV'], ['MV', 'IN'],
	['MV', 'IO'], ['JP', 'KR'], ['JP', 'TW'], ['TW', 'CN'], ['TW', 'PH'], ['PH', 'MY'],
	['PH', 'XS'], ['XS', 'VN'], ['VN', 'XP'], ['XP', 'CN'], ['XP', 'XS'], ['SG', 'ID'],
	// Europe
	['IT', 'MT'], ['FR', 'GB'], ['GB', 'NL'], ['GB', 'IM'], ['IM', 'IE'], ['FR', 'JE'],
	['JE', 'GG'], ['GG', 'GB'], ['GB', 'FO'], ['FO', 'IS'], ['IS', 'XJ'], ['XJ', 'XR'],
	['XR', 'NO'], ['NO', 'FO'],
	// North America
	// The State Department treats Hans Island (XI) separately, so Canada
	// and Greenland are connected by a game route across the strait.
	['GL', 'CA'], ['CA', 'PM'], ['US', 'BM'], ['BM', 'BS'], ['BS', 'US'], ['MX', 'CP'],
	['MX', 'CU'], ['CU', 'BS'], ['BS', 'TC'], ['TC', 'DO'], ['CU', 'HT'], ['HT', 'XV'],
	['XV', 'JM'], ['JM', 'KY'], ['KY', 'CU'], ['JM', 'HN'], ['DO', 'PR'], ['PR', 'VI'],
	['VI', 'VG'], ['VG', 'AI'], ['AI', 'MF'], ['SX', 'BL'], ['BL', 'KN'], ['KN', 'MS'],
	['MS', 'AG'], ['AG', 'GP'], ['GP', 'DM'], ['DM', 'MQ'], ['MQ', 'LC'], ['LC', 'VC'],
	['VC', 'GD'], ['GD', 'TT'], ['TT', 'CW'], ['CW', 'AW'], ['AW', 'DO'], ['KN', 'AG'],
	['AI', 'BL'], ['BB', 'LC'], ['BB', 'VC'], ['AW', 'JM'],
	// Oceania
	['AU', 'HM'], ['AU', 'CC'], ['CC', 'CX'], ['CX', 'XA'], ['XA', 'AU'], ['AU', 'PG'],
	['PG', 'SB'], ['SB', 'VU'], ['VU', 'NC'], ['NC', 'XC'], ['XC', 'AU'], ['PG', 'XC'],
	['AU', 'NF'], ['NF', 'NZ'], ['NZ', 'TO'], ['TO', 'FJ'], ['FJ', 'VU'], ['NF', 'NC'],
	['PG', 'PW'], ['PW', 'GU'], ['GU', 'MP'], ['MP', 'QW'], ['QW', 'MH'], ['MH', 'FM'],
	['FM', 'PW'], ['FM', 'NR'], ['NR', 'KI'], ['KI', 'TV'], ['TV', 'FJ'], ['NR', 'SB'],
	['MH', 'KI'], ['QW', 'QM'], ['QM', 'XU'], ['XU', 'XM'], ['XM', 'XL'], ['XL', 'XQ'],
	['XQ', 'XB'], ['XB', 'XH'], ['XH', 'KI'], ['XB', 'KI'], ['MH', 'XH'], ['XQ', 'TK'],
	['TK', 'WS'], ['WS', 'AS'], ['AS', 'CK'], ['CK', 'PF'], ['PF', 'PN'], ['TK', 'WF'],
	['WF', 'TV'], ['WF', 'WS'], ['NU', 'TO'], ['TO', 'WS'], ['NU', 'CK'], ['FJ', 'WF'],
	// South America
	['AR', 'FK'], ['FK', 'GS'], ['FK', 'CL'],
	// Between continents
	['BV', 'NEU'], ['CV', 'BB'], ['TF', 'HM'], ['CV', 'BR'], ['MAW', 'IO'], ['TRO', 'NO'],
	['ROT', 'PA'], ['MCM', 'NZ'], ['PAL', 'CL'], ['JP', 'US'], ['JP', 'CL'], ['IS', 'GL'],
	['GB', 'AU'], ['PT', 'BR'], ['XU', 'US'], ['PN', 'CL'],
];
