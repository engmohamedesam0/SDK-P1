// ============================================
// Egypt Map Viewer - Main Application File
// ============================================

// global variables
var myMap = null;
var myView = null;
var egyptLayer = null;
var complaintsLayer = null;
var isPicking = false;
var clickHandler = null;
var pickedPoint = null;
var pendingMarker = null;

// ---- load everything when page is ready ----
require([
  "esri/config",
  "esri/Map",
  "esri/views/MapView",
  "esri/layers/FeatureLayer",
  "esri/renderers/ClassBreaksRenderer",
  "esri/renderers/UniqueValueRenderer",
  "esri/symbols/SimpleFillSymbol",
  "esri/symbols/SimpleMarkerSymbol",
  "esri/symbols/SimpleLineSymbol",
  "esri/Graphic"
], function(
  esriConfig,
  Map,
  MapView,
  FeatureLayer,
  ClassBreaksRenderer,
  UniqueValueRenderer,
  SimpleFillSymbol,
  SimpleMarkerSymbol,
  SimpleLineSymbol,
  Graphic
) {

  // set API key
  esriConfig.apiKey = MY_API_KEY;

  // create the map
  myMap = new Map({
    basemap: "gray-vector"
  });

  // create the map view
  myView = new MapView({
    container: "viewDiv",
    map: myMap,
    center: [30, 27],
    zoom: 5
  });

  // ---- POPULATION RENDERER ----
  var populationRenderer = new ClassBreaksRenderer({
    field: "population",
    defaultSymbol: new SimpleFillSymbol({
      color: "#cccccc",
      outline: { color: "#ffffff", width: 0.5 }
    }),
    defaultLabel: "No Data",
    classBreakInfos: [
      {
        minValue: 0,
        maxValue: 143180,
        label: "< 143,180",
        symbol: new SimpleFillSymbol({
          color: "#1a6b3c",
          outline: { color: "#ffffff", width: 0.5 }
        })
      },
      {
        minValue: 143180,
        maxValue: 2743595,
        label: "143,180 – 2,743,595",
        symbol: new SimpleFillSymbol({
          color: "#5aab7a",
          outline: { color: "#ffffff", width: 0.5 }
        })
      },
      {
        minValue: 2743595,
        maxValue: 5344010,
        label: "2,743,595 – 5,344,010",
        symbol: new SimpleFillSymbol({
          color: "#e8e8e8",
          outline: { color: "#999999", width: 0.5 }
        })
      },
      {
        minValue: 5344010,
        maxValue: 7944425,
        label: "5,344,010 – 7,944,425",
        symbol: new SimpleFillSymbol({
          color: "#9b6db5",
          outline: { color: "#ffffff", width: 0.5 }
        })
      },
      {
        minValue: 7944425,
        maxValue: 99999999,
        label: "> 7,944,425",
        symbol: new SimpleFillSymbol({
          color: "#5a1f7a",
          outline: { color: "#ffffff", width: 0.5 }
        })
      }
    ]
  });

  // ---- EGYPT GOVERNORATES LAYER ----
  egyptLayer = new FeatureLayer({
    url: EGYPT_LAYER,
    title: "Egypt Governorates",
    outFields: ["*"],
    renderer: populationRenderer,
    popupTemplate: {
      title: "{name_en} Governorate",
      content: function(feature) {
        var attrs = feature.graphic.attributes;
        var area = Math.round(attrs.Shape__Area / 1000000);
        var density = Math.round(attrs.population / area);
        var html = "<b>Arabic Name:</b> " + attrs.name_ar + "<br/>";
        html += "<b>Population:</b> " + Number(attrs.population).toLocaleString() + "<br/>";
        html += "<b>Area:</b> " + area.toLocaleString() + " km²<br/>";
        html += "<b>Density:</b> " + density.toLocaleString() + " person/km²";
        return html;
      }
    }
  });

  // ---- COMPLAINTS RENDERER ----
  var complaintsRenderer = new UniqueValueRenderer({
    field: "IssueType",
    uniqueValueInfos: [
      {
        value: 0,
        label: "Illegal Construction",
        symbol: new SimpleMarkerSymbol({
          style: "square",
          color: "#e63030",
          size: 10,
          outline: new SimpleLineSymbol({ color: "#ffffff", width: 1 })
        })
      },
      {
        value: 1,
        label: "Road Problem",
        symbol: new SimpleMarkerSymbol({
          style: "circle",
          color: "#1565c0",
          size: 10,
          outline: new SimpleLineSymbol({ color: "#ffffff", width: 1 })
        })
      }
    ]
  });

  // ---- COMPLAINTS LAYER ----
  complaintsLayer = new FeatureLayer({
    url: COMPLAINTS_LAYER,
    title: "Complaints",
    outFields: ["*"],
    renderer: complaintsRenderer,
    popupTemplate: {
      title: "Complaint",
      content: "<b>Type:</b> {IssueType}<br/><b>Description:</b> {Description}<br/><b>Date:</b> {ReportedAt}"
    }
  });

  // add layers to map
  myMap.addMany([egyptLayer, complaintsLayer]);

  // wait until egypt layer loads then get stats
  egyptLayer.when(function() {
    loadStats();
  });

  // watch when map stops moving - update visible stats
  myView.watch("stationary", function(isStationary) {
    if (isStationary == true) {
      updateVisibleStats();
    }
  });

  // ---- SEARCH FUNCTION ----
  window.searchGov = function(text) {
    var resultsDiv = document.getElementById("search-results");
    resultsDiv.innerHTML = "";

    if (text.length < 1) return;

    var query = egyptLayer.createQuery();
    query.where = "name_en LIKE '%" + text + "%' OR name_ar LIKE '%" + text + "%'";
    query.outFields = ["name_en", "name_ar", "OBJECTID"];
    query.returnGeometry = true;
    query.num = 6;

    egyptLayer.queryFeatures(query).then(function(result) {
      if (result.features.length == 0) {
        resultsDiv.innerHTML = "<p style='font-size:13px;color:#888;'>No results found.</p>";
        return;
      }

      result.features.forEach(function(feature) {
        var item = document.createElement("div");
        item.className = "search-result-item";
        item.textContent = feature.attributes.name_en + " / " + feature.attributes.name_ar;
        item.onclick = function() {
          myView.goTo(feature.geometry.extent.expand(1.5));
          resultsDiv.innerHTML = "";
          document.getElementById("search-input").value = "";
        };
        resultsDiv.appendChild(item);
      });
    });
  };

  // ---- BASEMAP CHANGE ----
  window.changeBasemap = function(basemapName) {
    myMap.basemap = basemapName;
  };

  // ---- LAYER TOGGLE ----
  window.toggleLayer = function(layerName, isVisible) {
    if (layerName == "egypt") {
      egyptLayer.visible = isVisible;
    } else if (layerName == "complaints") {
      complaintsLayer.visible = isVisible;
    }
  };

  // ---- LOAD STATS ----
  function loadStats() {
    var q = {where: "1=1"};
    egyptLayer.queryFeatureCount(q).then(function(count) {
      document.getElementById("total-gov").textContent = count;
    });

    // complaints count
    complaintsLayer.queryFeatureCount({where: "1=1"}).then(function(count) {
      document.getElementById("complaint-count").textContent = count;
    }).catch(function() {
      document.getElementById("complaint-count").textContent = "N/A";
    });
  }

  function updateVisibleStats() {
    if (!myView.extent) return;

    var query = {
      geometry: myView.extent,
      spatialRelationship: "intersects"
    };

    egyptLayer.queryFeatureCount(query).then(function(count) {
      document.getElementById("visible-gov").textContent = count;
    });

    egyptLayer.queryFeatures({
      geometry: myView.extent,
      spatialRelationship: "intersects",
      outStatistics: [{
        statisticType: "sum",
        onStatisticField: "population",
        outStatisticFieldName: "totalPop"
      }]
    }).then(function(result) {
      var pop = 0;
      if (result.features.length > 0) {
        pop = result.features[0].attributes.totalPop || 0;
      }
      document.getElementById("total-pop").textContent = Number(pop).toLocaleString();
    });
  }

  // ---- PICK LOCATION FROM MAP ----
  window.startPickingLocation = function() {
    var btn = document.getElementById("pick-location-btn");

    if (isPicking) {
      // cancel picking
      isPicking = false;
      btn.textContent = "📍 Pick Location on Map";
      btn.classList.remove("picking");
      myView.container.style.cursor = "default";
      if (clickHandler) {
        clickHandler.remove();
        clickHandler = null;
      }
      document.getElementById("location-status").textContent = "Cancelled.";
      return;
    }

    // start picking
    isPicking = true;
    btn.textContent = "❌ Cancel";
    btn.classList.add("picking");
    myView.container.style.cursor = "crosshair";
    document.getElementById("location-status").textContent = "Click on the map to choose location...";

    clickHandler = myView.on("click", function(event) {
      event.stopPropagation();
      pickedPoint = event.mapPoint;

      // remove old marker
      if (pendingMarker) {
        myView.graphics.remove(pendingMarker);
      }

      // add new marker
      pendingMarker = new Graphic({
        geometry: pickedPoint,
        symbol: new SimpleMarkerSymbol({
          style: "diamond",
          color: "#f47c20",
          size: 14,
          outline: new SimpleLineSymbol({ color: "#333333", width: 1.5 })
        })
      });
      myView.graphics.add(pendingMarker);

      // stop picking mode
      isPicking = false;
      btn.textContent = "📍 Pick Location on Map";
      btn.classList.remove("picking");
      myView.container.style.cursor = "default";
      clickHandler.remove();
      clickHandler = null;

      document.getElementById("location-status").textContent = "✅ Location selected!";
      checkSubmitReady();
    });
  };

  // check if we can enable submit button
  window.checkSubmitReady = function() {
    var desc = document.getElementById("complaint-desc").value.trim();
    var btn = document.getElementById("submit-btn");
    if (pickedPoint != null && desc.length > 0) {
      btn.disabled = false;
    } else {
      btn.disabled = true;
    }
  };

  // add event listener for textarea
  document.getElementById("complaint-desc").addEventListener("input", function() {
    window.checkSubmitReady();
  });

  // ---- SUBMIT COMPLAINT ----
  window.submitComplaint = function() {
    var btn = document.getElementById("submit-btn");
    var msgDiv = document.getElementById("submit-msg");

    btn.disabled = true;
    btn.textContent = "Saving...";

    var typeVal = Number(document.getElementById("complaint-type").value);
    var desc = document.getElementById("complaint-desc").value.trim();

    // get current date/time
    var now = new Date();
    var dateStr = now.getFullYear() + "-" + 
                  String(now.getMonth()+1).padStart(2,"0") + "-" + 
                  String(now.getDate()).padStart(2,"0") + " " +
                  String(now.getHours()).padStart(2,"0") + ":" +
                  String(now.getMinutes()).padStart(2,"0") + ":00";

    var newFeature = {
      geometry: pickedPoint,
      attributes: {
        IssueType: typeVal,
        Description: desc,
        ReportedAt: dateStr
      }
    };

    complaintsLayer.applyEdits({
      addFeatures: [newFeature]
    }).then(function(result) {
      var editResult = result.addFeatureResults[0];
      if (editResult.error) {
        throw editResult.error;
      }

      // success
      msgDiv.textContent = "✅ Complaint submitted successfully!";
      msgDiv.className = "success";
      msgDiv.style.display = "block";

      // reset the form
      document.getElementById("complaint-desc").value = "";
      document.getElementById("complaint-type").value = "0";
      if (pendingMarker) {
        myView.graphics.remove(pendingMarker);
        pendingMarker = null;
      }
      pickedPoint = null;
      document.getElementById("location-status").textContent = "";

      btn.textContent = "✅ Submit";

      // hide message after 4 seconds
      setTimeout(function() {
        msgDiv.style.display = "none";
      }, 4000);

    }).catch(function(err) {
      console.log("Error:", err);
      msgDiv.textContent = "❌ Error saving complaint. Please try again.";
      msgDiv.className = "error";
      msgDiv.style.display = "block";
      btn.disabled = false;
      btn.textContent = "✅ Submit";
    });
  };

}); // end require


// ---- PANEL SWITCH FUNCTION ----
// this is outside require because it only deals with HTML
function showPanel(panelId, clickedBtn) {
  // hide all panels
  var allPanels = document.querySelectorAll(".panel-section");
  allPanels.forEach(function(p) {
    p.style.display = "none";
  });

  // remove active from all buttons
  var allBtns = document.querySelectorAll(".nav-btn");
  allBtns.forEach(function(b) {
    b.classList.remove("active");
  });

  // show selected panel
  document.getElementById(panelId).style.display = "block";
  clickedBtn.classList.add("active");
}
