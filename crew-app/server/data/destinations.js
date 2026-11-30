// Hand-qualified destination list (10 places). NOT generated from keyword counts.
// Each activity has a `tier`: 'official' = quoted from a government tourism or UNESCO page (`url`), 'community' = quoted from the
// Wikivoyage article only and not yet confirmed by an official source. A screen must not present community items as official.
// Each activity was chosen by reading the place's Wikivoyage article (CC BY-SA 4.0, retrieved 27 Nov 2026, revision
// in `source.revid`) and carries the exact sentence that supports it in `quote`. An interest is listed for a place only
// when the article names a concrete place or activity for it. Warnings and negative mentions were not counted.
// It holds no prices, ratings, flights, weather or stay data: the PRD lists the price data source as open.
// Photos are Wikimedia Commons files with their author and licence in `photo`; each file's description page is `photo.page`.
export const SOURCE = Object.freeze({ name: 'Wikivoyage', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', retrieved: '2026-11-27' });
export const CATALOGUE = Object.freeze([
  {
    "id": "goa",
    "name": "Goa",
    "photo": {
      "src": "/assets/photos/dest/goa.jpg",
      "author": "Sam 8393",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "page": "https://commons.wikimedia.org/wiki/File:BeachFun.jpg"
    },
    "source": {
      "name": "Wikivoyage",
      "page": "Goa",
      "url": "https://en.wikivoyage.org/wiki/Goa",
      "revid": 5407841
    },
    "activities": [
      {
        "interest": "Beaches",
        "label": "Calangute, Baga, Anjuna and Agonda beaches",
        "quote": "The Queen of Goa",
        "tier": "official",
        "url": "https://goa-tourism.com/guide/calangute-beach-belt/"
      },
      {
        "interest": "Nightlife",
        "label": "Baga and Calangute clubs and pubs",
        "quote": "electrifying nightlife, parties, clubs",
        "tier": "official",
        "url": "https://goa-tourism.com/popular-destination/baga/"
      },
      {
        "interest": "Seafood",
        "label": "Goan fish and prawn curries",
        "quote": "made mostly using fish, prawns",
        "tier": "official",
        "url": "https://goa-tourism.com/food/know-your-favourite-dishes/"
      },
      {
        "interest": "Water sports",
        "label": "Jet-ski, banana rides and parasailing",
        "quote": "Jet-ski — with banana ride, bumper ride and parasailing",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Goa"
      },
      {
        "interest": "History",
        "label": "Old Goa churches and convents",
        "quote": "it is home of 16th-century churches, convents and monuments",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Goa"
      },
      {
        "interest": "Shopping",
        "label": "Mapusa market",
        "quote": "Mapusa is one of the important market centres in Goa",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Goa"
      }
    ]
  },
  {
    "id": "gokarna",
    "name": "Gokarna",
    "photo": {
      "src": "/assets/photos/dest/gokarna.jpg",
      "author": "Aleksriis",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "page": "https://commons.wikimedia.org/wiki/File:Delight_india.jpg"
    },
    "source": {
      "name": "Wikivoyage",
      "page": "Gokarna",
      "url": "https://en.wikivoyage.org/wiki/Gokarna",
      "revid": 5241763
    },
    "activities": [
      {
        "interest": "Beaches",
        "label": "Kudle, Om, Half Moon and Paradise beaches",
        "quote": "pristine, uncrowded beaches",
        "tier": "official",
        "url": "https://karnatakatourism.org/en/destinations/gokarna/"
      },
      {
        "interest": "Water sports",
        "label": "Water sports and boat rides at Om Beach",
        "quote": "Om Beach is the hub for water sports",
        "tier": "official",
        "url": "https://karnatakatourism.org/en/destinations/gokarna/"
      },
      {
        "interest": "Cafes",
        "label": "Laid-back beach cafes at Kudle",
        "quote": "laid-back cafes",
        "tier": "official",
        "url": "https://karnatakatourism.org/en/destinations/gokarna/"
      },
      {
        "interest": "Treks",
        "label": "Cliffside trek between Om and Half Moon beaches",
        "quote": "cliffside trek from Om Beach",
        "tier": "official",
        "url": "https://karnatakatourism.org/en/destinations/gokarna/"
      },
      {
        "interest": "History",
        "label": "Mahabaleshwar temple town and Shiva Ratri",
        "quote": "Visit during Shiva Ratri (Feb-Mar) festival",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Gokarna"
      }
    ]
  },
  {
    "id": "manali",
    "name": "Manali",
    "photo": {
      "src": "/assets/photos/dest/manali.jpg",
      "author": "Neerajsinghazm",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "page": "https://commons.wikimedia.org/wiki/File:Manali_City.jpg"
    },
    "source": {
      "name": "Wikivoyage",
      "page": "Manali",
      "url": "https://en.wikivoyage.org/wiki/Manali",
      "revid": 5430865
    },
    "activities": [
      {
        "interest": "Water sports",
        "label": "White-water rafting on the Beas",
        "quote": "white water rafting",
        "tier": "official",
        "url": "https://himachaltourism.gov.in/destination/manali/"
      },
      {
        "interest": "Cafes",
        "label": "Mall Road and Old Manali cafes",
        "quote": "hippie style cafes",
        "tier": "official",
        "url": "https://himachaltourism.gov.in/destination/manali/"
      },
      {
        "interest": "Shopping",
        "label": "Mall Road shopping, woollens and Himachali handicrafts",
        "quote": "Himachali handloom and handicraft products",
        "tier": "official",
        "url": "https://himachaltourism.gov.in/destination/manali/"
      },
      {
        "interest": "Treks",
        "label": "Beas Kund and Chandrakhani Pass treks",
        "quote": "A staging point for a number of treks (Beas Kund, Chandrakhani Pass)",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Manali"
      },
      {
        "interest": "History",
        "label": "Hidimba cave temple",
        "quote": "It is an ancient cave temple dedicated to Hidimbi Dev",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Manali"
      }
    ]
  },
  {
    "id": "rishikesh",
    "name": "Rishikesh",
    "photo": {
      "src": "/assets/photos/dest/rishikesh.jpg",
      "author": "VK1983",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "page": "https://commons.wikimedia.org/wiki/File:Trayambakeshwar_Temple_VK.jpg"
    },
    "source": {
      "name": "Wikivoyage",
      "page": "Rishikesh",
      "url": "https://en.wikivoyage.org/wiki/Rishikesh",
      "revid": 5439925
    },
    "activities": [
      {
        "interest": "Water sports",
        "label": "White-water rafting on the Ganges",
        "quote": "Whitewater rafting session on the Ganges",
        "tier": "official",
        "url": "https://www.uttarakhandtourism.gov.in/blogs/best-adventures-to-try-in-uttarakhand"
      },
      {
        "interest": "Cafes",
        "label": "Backpacker cafes at Laxman Jhula",
        "quote": "there's no shortage of multi-cuisine backpacker cafes, especially in Laxman Jhula",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Rishikesh"
      },
      {
        "interest": "History",
        "label": "Evening Pooja and Aarti",
        "quote": "A must-visit in the evening for the Pooja/Aarti",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Rishikesh"
      }
    ]
  },
  {
    "id": "hampi",
    "name": "Hampi",
    "photo": {
      "src": "/assets/photos/dest/hampi.jpg",
      "author": "iMahesh",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "page": "https://commons.wikimedia.org/wiki/File:Wide_angle_of_Galigopuram_of_Virupaksha_Temple,_Hampi_(04)_(cropped).jpg"
    },
    "source": {
      "name": "Wikivoyage",
      "page": "Hampi",
      "url": "https://en.wikivoyage.org/wiki/Hampi",
      "revid": 5372353
    },
    "activities": [
      {
        "interest": "History",
        "label": "Virupaksha Temple and the Vijayanagara ruins (World Heritage site)",
        "quote": "last capital of the last great Hindu Kingdom of Vijayanagar",
        "tier": "official",
        "url": "https://whc.unesco.org/en/list/241/"
      },
      {
        "interest": "Cafes",
        "label": "Riverside coffee shops and cafes",
        "quote": "All Tribes Coffee Shop",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Hampi"
      }
    ]
  },
  {
    "id": "havelock",
    "name": "Havelock Island",
    "photo": {
      "src": "/assets/photos/dest/havelock.jpg",
      "author": "Dr. K. Vedhagiri",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "page": "https://commons.wikimedia.org/wiki/File:Havelock,_Andaman_%26_Nicobar_Islands.JPG"
    },
    "source": {
      "name": "Wikivoyage",
      "page": "Havelock Island",
      "url": "https://en.wikivoyage.org/wiki/Havelock_Island",
      "revid": 5421680
    },
    "activities": [
      {
        "interest": "Beaches",
        "label": "Radhanagar Beach",
        "quote": "Sunset at Radha Nagar Beach",
        "tier": "official",
        "url": "https://andamantourism.gov.in/"
      },
      {
        "interest": "Water sports",
        "label": "Scuba diving and snorkelling over coral reefs",
        "quote": "Scuba Diving",
        "tier": "official",
        "url": "https://andamantourism.gov.in/"
      },
      {
        "interest": "Seafood",
        "label": "Seafood on the island",
        "quote": "eating great seafood",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Havelock_Island"
      }
    ]
  },
  {
    "id": "pondicherry",
    "name": "Pondicherry",
    "photo": {
      "src": "/assets/photos/dest/pondicherry.jpg",
      "author": "Karthik Easvur",
      "license": "CC BY-SA 3.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0",
      "page": "https://commons.wikimedia.org/wiki/File:Pondicherry-Rock_beach_aerial_view.jpg"
    },
    "source": {
      "name": "Wikivoyage",
      "page": "Pondicherry",
      "url": "https://en.wikivoyage.org/wiki/Pondicherry",
      "revid": 5414628
    },
    "activities": [
      {
        "interest": "Beaches",
        "label": "Promenade, Serenity and Paradise beaches",
        "quote": "Sandy beaches, clean promenades",
        "tier": "official",
        "url": "https://tourism.py.gov.in/"
      },
      {
        "interest": "Water sports",
        "label": "Surfing near Serenity Beach",
        "quote": "vibrant surfing scene",
        "tier": "official",
        "url": "https://www.incredibleindia.gov.in/en/puducherry/puducherry/exploring-puducherry"
      },
      {
        "interest": "History",
        "label": "French colonial heritage and Auroville",
        "quote": "heritage villas",
        "tier": "official",
        "url": "https://tourism.py.gov.in/"
      },
      {
        "interest": "Cafes",
        "label": "Coromandel Cafe and other town cafes",
        "quote": "Coromandel Cafe",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Pondicherry"
      },
      {
        "interest": "Seafood",
        "label": "Fried fish and prawn bajji",
        "quote": "seafood like fried fish, prawn bajji and parota",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Pondicherry"
      }
    ]
  },
  {
    "id": "udaipur",
    "name": "Udaipur",
    "photo": {
      "src": "/assets/photos/dest/udaipur.jpg",
      "author": "Geri from Biel/Bienne, Schweiz",
      "license": "CC BY-SA 2.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0",
      "page": "https://commons.wikimedia.org/wiki/File:Evening_view,_City_Palace,_Udaipur.jpg"
    },
    "source": {
      "name": "Wikivoyage",
      "page": "Udaipur",
      "url": "https://en.wikivoyage.org/wiki/Udaipur",
      "revid": 5442723
    },
    "activities": [
      {
        "interest": "History",
        "label": "City Palace above Lake Pichola",
        "quote": "towers over Lake Pichola",
        "tier": "official",
        "url": "https://www.tourism.rajasthan.gov.in/content/rajasthan-tourism/en/tourist-destinations/udaipur-city-palace.html"
      },
      {
        "interest": "Shopping",
        "label": "Hathi Pol and Bada Bazaar handicrafts",
        "quote": "Hathi Pol Bazaar boasts handmade handicrafts",
        "tier": "official",
        "url": "https://www.incredibleindia.gov.in/en/rajasthan/udaipur/discover-udaipurs-ultimate-shopping-paradise"
      }
    ]
  },
  {
    "id": "jaipur",
    "name": "Jaipur",
    "photo": {
      "src": "/assets/photos/dest/jaipur.jpg",
      "author": "Chainwit.",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "page": "https://commons.wikimedia.org/wiki/File:East_facade_Hawa_Mahal_Jaipur_from_ground_level_(July_2022)_-_img_01.jpg"
    },
    "source": {
      "name": "Wikivoyage",
      "page": "Jaipur",
      "url": "https://en.wikivoyage.org/wiki/Jaipur",
      "revid": 5436133
    },
    "activities": [
      {
        "interest": "History",
        "label": "Amber Fort and the City Palace",
        "quote": "The City Palace Complex includes the Mubarak Mahal",
        "tier": "official",
        "url": "https://www.tourism.rajasthan.gov.in/jaipur.html"
      },
      {
        "interest": "Shopping",
        "label": "Johari Bazaar and Bapu Bazaar",
        "quote": "Johari Bazaar Road is famous for Rajasthani jewellery",
        "tier": "official",
        "url": "https://www.incredibleindia.gov.in/en/rajasthan/jaipur"
      }
    ]
  },
  {
    "id": "munnar",
    "name": "Munnar",
    "photo": {
      "src": "/assets/photos/dest/munnar.jpg",
      "author": "Kondephy",
      "license": "CC BY-SA 4.0",
      "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
      "page": "https://commons.wikimedia.org/wiki/File:Munnar_Overview.jpg"
    },
    "source": {
      "name": "Wikivoyage",
      "page": "Munnar",
      "url": "https://en.wikivoyage.org/wiki/Munnar",
      "revid": 5437098
    },
    "activities": [
      {
        "interest": "Treks",
        "label": "Eravikulam National Park treks",
        "quote": "Treks to the peak are allowed with permission",
        "tier": "official",
        "url": "https://www.keralatourism.org/kerala-article/2010/munnar-hill-station/59"
      },
      {
        "interest": "History",
        "label": "Christ Church and the Munnar Supply Association heritage store",
        "quote": "Munnar Supply Association (MSA), Set up in 1900",
        "tier": "community",
        "url": "https://en.wikivoyage.org/wiki/Munnar"
      }
    ]
  }
]);
