# Apple Watch Product Schema Research

**Generated:** 2027-01-01
**Scope:** Seller upload fields for Apple Watch listings on Tradibu
**Decision:** Use `Apple Watch` as a dedicated product type under electronic smartwatches. Do not use the traditional `Watches` schema.

## Evidence reviewed

Apple's current comparison page lists the active lineup and distinguishes case size, case material, display, connectivity, battery, health features and compatibility by model. The Apple Support technical specifications pages provide the detailed hardware vocabulary for Series, Ultra and SE models. Apple's model-identification page explains that the Axxxx model number identifies the watch, while its compatibility page shows that required iPhone, iOS and watchOS versions vary by generation.

- [Apple Watch Compare Models](https://www.apple.com/watch/compare/)
- [Identify your Apple Watch](https://support.apple.com/en-us/108056)
- [Apple Watch and iPhone compatibility](https://support.apple.com/en-la/118490)
- [Apple Watch Series 11 Tech Specs](https://support.apple.com/en-la/125093)
- [Apple Watch Ultra 3 Tech Specs](https://support.apple.com/en-tm/125095)
- [Apple Watch SE 3 Tech Specs](https://support.apple.com/en-gb/125094)
- [About Activation Lock on Apple Watch](https://support.apple.com/en-gb/102573)

## Why the fields are separated

An Apple Watch listing cannot be accurately represented by only `brand`, `model`, `case size`, and `battery`. The same family can have different case materials, sizes, display covers, GPS or GPS + Cellular connectivity, bands, sensors, battery claims and regional compatibility. The schema therefore stores the exact seller-confirmed facts without pretending that one Series, SE or Ultra specification applies to every Apple Watch.

## Seller-facing field groups

### Identity and configuration

`brand`, `model`, `collection`, `generation`, `modelNumber`, `partNumber`, `caseSize`, `caseMaterial`, and `color` identify the exact sellable configuration. The model number is an Apple Axxxx identifier; serial numbers, IMEI values and Apple Account information must never be entered into a public listing.

### Physical and display specification

`caseBackMaterial`, `displayCover`, `displayType`, `displaySize`, `displayResolution`, `displayBrightness`, `alwaysOnDisplay`, `dimensions`, `weight`, `bandIncluded`, `bandMaterial`, `bandSize`, and `wristFit` describe what the buyer will physically receive and wear.

### Hardware, network and compatibility

`chip`, `storage`, `connectivity`, `cellularCompatibility`, `wifi`, `bluetooth`, `gps`, `nfcApplePay`, `operatingSystem`, and `iphoneCompatibility` prevent a GPS watch from being presented as a cellular watch or an incompatible used model from being sold without disclosure.

### Health, safety and durability

`sensors`, `healthFeatures`, `waterResistance`, `dustResistance`, and `depthRating` are seller-entered facts selected only when confirmed for the exact model and region. Health and safety features can depend on hardware, software and regional availability, so the form does not auto-claim them.

### Battery, ownership and sale readiness

`batteryLifeNormal`, `batteryLifeLowPower`, `fastCharging`, `chargerType`, `batteryHealth`, `activationLockStatus`, `carrierStatus`, `condition`, `includedInBox`, and `warranty` cover the information that determines whether a new, used or refurbished watch is actually ready for a buyer. Apple specifically instructs sellers to remove Activation Lock before selling or giving away a watch.

## Implementation decision

- Product type key: `apple-watch`.
- Allowed in: `Electronics` and `Phones & Accessories` code-defined smart-watch contexts.
- Not added to the traditional `Watches` category, because Tradibu's taxonomy intentionally separates smartwatches from traditional watches.
- Core identity, configuration, connectivity, water-resistance, normal battery-life, Activation Lock and condition are required.
- Model-dependent values remain seller-entered and are not fabricated from a generic Apple Watch record.
- The schema is available immediately through the existing code-defined seller form and CSV template. It also remains compatible with the admin-defined persistent schema registry after that migration is safely applied.

## Product upload rule

Before publishing, a seller must enter the exact model/generation and configuration, upload clear photos of the watch front, back, case and included band/charger, disclose condition and battery health where applicable, and confirm that Activation Lock is removed. This schema does not create a product, price, inventory, image or warranty claim automatically.
