"use strict";
const form = document.querySelector(".form");
const inputDistance = document.querySelector(".input-distance");
const inputElev = document.querySelector(".input-elev");
const inputDuration = document.querySelector(".input-duration");
const inputType = document.querySelector(".input-type");
const inputCadence = document.querySelector(".input-cadence");
const containerWorkouts = document.querySelector(".workouts");
const closeButton = document.querySelector(".delete");
const popupCloseButton = document.querySelector(".leaflet-popup-close-button");
const editButton = document.querySelector(".edit");
const sortButtonOne = document.getElementById("one");
const sortButtonTwo = document.getElementById("two");
const sortButtonThree = document.getElementById("three");
const sortButtonFour = document.getElementById("four");
const sort = document.querySelector(".workout-sort");
const sortButtonWrapper = document.querySelector(".sort-button-wrapper");
const resetButton = document.querySelector(".reset-button");
const summary = document.querySelector(".summary");

let map, mapEvent;

class Workout {
  date = new Date();
  id = (Date.now() + "").slice(-10);
  constructor(coords, distance, duration) {
    this.coords = coords; // [lat, lng]
    this.distance = +distance;
    this.duration = +duration;
  }
  _setDiscription() {
    const months = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    this.description = `${this.type[0].toUpperCase()}${this.type.slice(1)} on 
    ${months[this.date.getMonth()]} ${this.date.getDate()} `;
  }
}
class Running extends Workout {
  type = "running";
  constructor(coords, distance, duration, cadence) {
    super(coords, distance, duration);
    this.cadence = cadence;
    this.calcPace();
    this._setDiscription();
  }
  calcPace() {
    if (!this.distance) return;
    this.pace = this.duration / this.distance;

    return this.pace;
  }
}

class Cycling extends Workout {
  type = "cycling";
  constructor(coords, distance, duration, elevGain) {
    super(coords, distance, duration);
    this.elevGain = elevGain;
    this.calcSpeed();
    this._setDiscription();
  }
  calcSpeed() {
    if (!this.duration) return;
    this.speed = this.distance / (this.duration / 60);
    return this.speed;
  }
}

class App {
  #map;
  #mapEvent;
  #workouts = [];
  #mapZoomLevel = 13;
  #editingWorkout;
  #editingWorkoutEl;
  #originalWorkouts = []; //because sort makes a new array you can't unsort
  #sorted = false;
  constructor() {
    this._getPosition();

    //get data from local storage
    this._getLocalStorage();

    //show marker
    form.addEventListener("submit", this._newWorkout.bind(this));

    //toggle select
    inputType.addEventListener("change", this._toggleElevationField.bind(this));
    containerWorkouts.addEventListener("click", this._deleteWorkout.bind(this));
    containerWorkouts.addEventListener("click", this._moveToPopup.bind(this));
    document.addEventListener("click", this._deletePopup.bind(this));
    containerWorkouts.addEventListener("click", this._editWorkout.bind(this));
    sortButtonOne.addEventListener("click", this._sortButtonOne.bind(this));
    sortButtonTwo.addEventListener("click", this._sortButtonTwo.bind(this));
    sortButtonThree.addEventListener("click", this._sortButtonThree.bind(this));
    sortButtonFour.addEventListener("click", this._sortButtonFour.bind(this));
    resetButton.addEventListener("click", this._resetButton.bind(this));
    this._openCloseResetButton();
  }

  _getPosition() {
    //get the current location
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        this._loadMap.bind(this),
        function () {
          alert("Could not get your position");
        },
      );
    }
  }

  _loadMap(position) {
    //takes two functions, one successful, two error

    const { latitude } = position.coords;
    const { longitude } = position.coords;
    const coords = [latitude, longitude];
    //we need to have a map id
    this.#map = L.map("map").setView(coords, this.#mapZoomLevel);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(this.#map);

    //we get the mapEvent from leaflet and the browser
    this.#map.on("click", this._showForm.bind(this));

    //because the map needs to load
    this.#workouts.forEach((work) => {
      this._renderWorkoutMarker(work);
    });

    //because we don't have any data at first, to move the map on click we do
    //event delegation
    //the method is called by the event listener so the this keyword is not
    //what we want so we bind it
  }

  _showForm(mapE) {
    this.#mapEvent = mapE;
    form.classList.remove("hidden");
    inputDistance.focus();
  }

  _toggleElevationField() {
    inputElev.closest(".form-row").classList.toggle("row-hidden");
    inputCadence.closest(".form-row").classList.toggle("row-hidden");
  }

  _newWorkout(e) {
    //loops over the array and checks finite
    const validInputs = (...inputs) =>
      inputs.every((inp) => Number.isFinite(inp));
    const allPositive = (...inputs) => inputs.every((inp) => inp > 0);
    e.preventDefault();
    // Get data from form
    const type = inputType.value;
    const distance = +inputDistance.value;
    const duration = +inputDuration.value;

    // 1. EDIT MODE — NO map click needed
    if (this.#editingWorkout) {
      const workout = this.#editingWorkout;
      if (!this.#editingWorkout) return;
      // Update values
      workout.type = type;
      workout.distance = +distance;
      workout.duration = +duration;

      if (type === "running") {
        workout.cadence = +inputCadence.value;
        workout.calcPace();
        delete workout.elevGain;
      }

      if (type === "cycling") {
        workout.elevGain = +inputElev.value;
        workout.calcSpeed();
        delete workout.cadence;
      }
      if (workout._setDiscription) workout._setDiscription();
      this.#editingWorkoutEl.style.display = "block";
      containerWorkouts.appendChild(form);

      this._updateWorkoutDOM(workout);
      this._updateMarker(workout);
      this._setLocalStorage();
      this._hideForm();
      this.#editingWorkout = null; // reset edit mode
      this.#editingWorkoutEl = null;

      return;
    }
    const { lat, lng } = this.#mapEvent.latlng;

    let workout;

    // If workout running, create running object
    if (type === "running") {
      const cadence = +inputCadence.value;
      // Check if data is valid
      if (
        !validInputs(distance, cadence, duration) ||
        !allPositive(distance, cadence, duration)
      )
        return alert("Inputs have to be positive numbers!");
      workout = new Running([lat, lng], distance, duration, cadence);
    }

    // If workout cycling, create cycling object
    if (type === "cycling") {
      const elevGain = +inputElev.value;
      if (
        !validInputs(distance, duration, elevGain) ||
        !allPositive(distance, duration)
      )
        return alert("Inputs have to be positive numbers!");
      workout = new Cycling([lat, lng], distance, duration, elevGain);
    }
    this.#workouts.push(workout);
    // Render workout on map as marker
    this._renderWorkoutMarker(workout);
    this._renderWorkout(workout);

    //set local storage to all workouts
    this._setLocalStorage();

    // Hide form + clear input fields
    inputDistance.value =
      inputCadence.value =
      inputElev.value =
      inputDuration.value =
        "";
    this._hideForm();
  }
  //Store every marker by its workout ID
  _markers = {};
  _renderWorkoutMarker(workout) {
    const marker = L.marker(workout.coords)
      .addTo(this.#map)
      .bindPopup(
        L.popup({
          maxWidth: 250,
          minWidth: 100,
          closeButton: false,
          autoClose: false,
          closeOnClick: false,
          className: `${workout.type}-popup`,
        }),
      )

      .setPopupContent(
        `       <div class="popup-content" data-id="${workout.id}">
       <div>
          ${workout.type === "running" ? "🏃‍♂️" : "🚴‍♀️"}${workout.description}
          </div>
          <div>
              <button class="popup-delete"> <svg class="popup-delete-adjust">
              <use
                xlink:href="icons.svg#icon-x"
              ></use>
            </svg></button>
       </div>
        </div>`,
      )
      .openPopup();

    //This saves the marker
    //Workouts and markers are now linked by their ID.
    this._markers[workout.id] = marker;
  }
  _renderWorkout(workout) {
    let html = `
    <li class="workout workout-${workout.type}" data-id="${workout.id}">
    
        <div class="grid">
         <div>
                     <button class="workout-icon edit">
            <svg class="workout-icon-edit">
              <use
                xlink:href="icons.svg#icon-edit-2"
              ></use>
            </svg> </button>
        
                 <button class="workout-icon delete">
            <svg class="workout-icon-delete">
              <use
                xlink:href="icons.svg#icon-trash"
              ></use>
            </svg> </button>
         </div>
      <h5 class="workout-calculated-head">${workout.description}</h5>
        <div class="workout-stat-one">
          <span class="icon">
            ${workout.type === "running" ? "🏃‍♂️" : "🚴‍♀️"}
          </span>
          <span class="workout-calculated-time">${workout.distance}</span>
          <span class="workout-calculated-unit">KM</span>
        </div>

        <div class="workout-stat-two">
          <span class="icon">⏱</span>
          <span class="workout-calculated-time">${workout.duration}</span>
          <span class="workout-calculated-unit">MIN</span>
        </div>
        ${
          workout.type === "running"
            ? `
              <div class="workout-stat-three">
                <span class="icon">⚡️</span>
                <span class="workout-calculated-time">${workout.pace.toFixed(1)}</span>
                <span class="workout-calculated-unit">MIN/KM</span>
              </div>

              <div class="workout-stat-four">
                <span class="icon">🦶🏻</span>
                <span class="workout-calculated-time">${workout.cadence}</span>
                <span class="workout-calculated-unit">SPM</span>
              </div>`
            : `<div class="workout-stat-three">
                <span class="icon">⚡️</span>
                <span class="workout-calculated-time">${workout.speed.toFixed(1)}</span>
                <span class="workout-calculated-unit">KM/H</span>
              </div>

              <div class="workout-stat-four">
                <span class="icon">⛰</span>
                <span class="workout-calculated-time">${workout.elevGain}</span>
                <span class="workout-calculated-unit">M</span>
              </div>`
        }
        </div> </li>`;
    const temp = document.createElement("div");
    temp.innerHTML = html;
    const newEl = temp.firstElementChild;
    if (this.#editingWorkout) {
      form.replaceWith(newEl);
    } else {
      containerWorkouts.insertAdjacentElement("beforeend", newEl);
    }
  }
  _moveToPopup(e) {
    //If the delete button was clicked, don’t move to popup.
    if (e.target.closest(".delete")) return;
    if (e.target.closest(".edit")) return;
    //This finds which workout the user clicked.
    const workoutEl = e.target.closest(".workout");
    if (!workoutEl) return;

    const workout = this.#workouts.find(
      (work) => work.id === workoutEl.dataset.id,
    );

    if (!workout) return;

    this.#map.setView(workout.coords, this.#mapZoomLevel, {
      animate: true,
      pan: { duration: 1 },
    });
  }
  _setLocalStorage() {
    localStorage.setItem("workouts", JSON.stringify(this.#workouts));
  }
  _getLocalStorage() {
    const data = JSON.parse(localStorage.getItem("workouts"));
    if (!data) return;
    this.#workouts = data;
    this.#originalWorkouts = [...data];
    this.#workouts = data.map((obj) => {
      let workout;
      if (obj.type === "running") {
        workout = new Running(
          obj.coords,
          +obj.distance,
          +obj.duration,
          +obj.cadence,
        );
      }

      if (obj.type === "cycling") {
        workout = new Cycling(
          obj.coords,
          +obj.distance,
          +obj.duration,
          +obj.elevGain,
        );
      }
      workout.id = obj.id;
      this.date = new Date();
      return workout;
    });

    this.#workouts.forEach((work) => this._renderWorkout(work));
  }

  reset() {
    localStorage.removeItem("workouts");
    location.reload();
  }
  _deleteWorkout(e) {
    const btn = e.target.closest(".delete");
    if (!btn) return;

    const workoutEl = btn.closest(".workout");
    //Gets the ID of the workout being deleted.
    const id = workoutEl.dataset.id;

    //Removes the workout from internal array.
    this.#workouts = this.#workouts.filter(
      (work) => work.id !== workoutEl.dataset.id,
    );

    // 2. Remove marker from map
    //Checks if we stored a marker for this ID.
    if (this._markers[id]) {
      this.#map.removeLayer(this._markers[id]);

      //Removes the marker from internal “drawer”.
      delete this._markers[id];
    }
    workoutEl.remove();
    this._setLocalStorage();
  }
  _deletePopup(e) {
    const btn = e.target.closest(".popup-delete");
    if (!btn) return;

    // find the div with data-id inside the popup
    const content = btn.closest(".popup-content");
    const id = content.dataset.id;

    // 1. remove marker from map
    if (this._markers[id]) {
      this.#map.removeLayer(this._markers[id]);
      delete this._markers[id];
    }

    // 2. remove workout element from list
    const workoutEl = document.querySelector(`.workout[data-id="${id}"]`);
    if (workoutEl) workoutEl.remove();

    // 3. remove from workouts array
    this.#workouts = this.#workouts.filter((work) => work.id !== id);

    // 4. close popup
    this.#map.closePopup();
    this._setLocalStorage();
  }
  _hideForm() {
    form.classList.add("hidden");
  }
  _createForm(workout) {
    const createdForm = document.createElement("form");
    createdForm.classList.add("form");
    createdForm.classList.add("workout");

    createdForm.innerHTML = ` <input type="submit" style="display: none" />
            <div class="form-row">
              <label for="workouts-input" class="workout-labels">Type</label>
              <select name="workouts-input" class="workout-inputs input-type">
                <option value="running" ${workout.type === "running" ? "selected" : ""}>Running</option>
                <option value="cycling" ${workout.type === "cycling" ? "selected" : ""}>Cycling</option>
              </select>
            </div>

            <div class="form-row">
              <label for="input-distance" class="workout-labels"
                >Distance</label
              >
              <input value="${workout.distance}"
                type="number"
                name="input-distance"
                class="workout-inputs input-distance"
                placeholder="km"
              />
            </div>

            <div class="form-row">
              <label for="input-duration" class="workout-labels"
                >Duration</label
              >
              <input  value="${workout.duration}"
                type="number"
                name="input-duration"
                class="workout-inputs input-duration"
                placeholder="min"
              />
            </div>

       `;
    if (workout.type === "running") {
      createdForm.innerHTML += `
  <div class="form-row">
              <label for="input-cadence" class="workout-labels">Cadence</label>
              <input
              value="${workout.cadence}"
                type="number"
                name="input-cadence"
                class="workout-inputs input-cadence"
                placeholder="step/min"
              />
            </div>
  `;
    }

    if (workout.type === "cycling") {
      createdForm.innerHTML += `
    <div class="form-row">
      <label for="input-elev" class="workout-labels">
        Elev Gain
      </label>
      <input
        value="${workout.elevGain}"
        type="number"
        name="input-elev"
        class="workout-inputs input-elev"
        placeholder="meters"
      />
    </div>
  
    `;
    }
    return createdForm;
  }

  _editWorkout(e) {
    const btn = e.target.closest(".edit");
    if (!btn) return;

    const workoutEl = e.target.closest(".workout");
    if (!workoutEl) return;

    const workout = this.#workouts.find((w) => w.id === workoutEl.dataset.id);
    if (!workout) return;
    const coords = workoutEl.getBoundingClientRect().height;

    // hide workout
    workoutEl.style.display = "none";

    // create a NEW form for THIS workout
    const editForm = this._createForm(workout);

    // insert form in same place
    workoutEl.after(editForm);

    // handle submit for THIS form only
    editForm.addEventListener("submit", (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation(); //blocks *all* other submit handlers

      // update workout
      workout.type = editForm.querySelector(".input-type").value;
      workout.distance = +editForm.querySelector(".input-distance").value;
      workout.duration = +editForm.querySelector(".input-duration").value;

      if (workout.type === "running") {
        workout.cadence = editForm.querySelector(".input-cadence").value;
        workout.calcPace();
        delete workout.elevGain;
      }

      if (workout.type === "cycling") {
        workout.elevGain = editForm.querySelector(".input-elev").value;
        workout.calcSpeed();
        delete workout.cadence;
      }

      workout._setDiscription?.();

      // remove form
      editForm.remove();

      // update UI + marker
      this._updateWorkoutDOM(workout);
      this._updateMarker(workout);
      this._setLocalStorage();
    });
  }
  _updateWorkoutDOM(workout) {
    if (!workout) return;

    const workoutEl = document.querySelector(
      `.workout[data-id="${workout.id}"]`,
    );
    if (!workoutEl) return;
    workoutEl.remove(); //remove old

    this._renderWorkout(workout); // render updater
  }
  _updateMarker(workout) {
    const marker = this._markers[workout.id];
    if (!marker) return;
    marker.setPopupContent(`    <div class="popup-content" data-id="${workout.id}">
       <div>
          ${workout.type === "running" ? "🏃‍♂️" : "🚴‍♀️"}${workout.description}
          </div>
          <div>
              <button class="popup-delete"> <svg class="popup-delete-adjust">
              <use
                xlink:href="icons.svg#icon-x"
              ></use>
            </svg></button>
       </div>
        </div>`);
  }
  _sort() {
    const allWorkouts = document.querySelectorAll(".workout");
    allWorkouts.forEach((workout) => (workout.style.transition = "none"));
  }

  _sortButtonOne() {
    this.#workouts.sort((a, b) => b.date - a.date);
    containerWorkouts.innerHTML = "";
    this.#workouts // render again
      .forEach((work) => this._renderWorkout(work));
    this._sort();
  }
  _sortButtonTwo() {
    this.#workouts.sort((a, b) => a.date - b.date);
    containerWorkouts.innerHTML = "";

    this.#workouts.forEach((work) => this._renderWorkout(work));
    this._sort();
  }
  _sortButtonThree() {
    this.#workouts.sort((a, b) => a.duration - b.duration);

    containerWorkouts.innerHTML = "";

    this.#workouts.forEach((work) => this._renderWorkout(work));
    this._sort();
  }
  _sortButtonFour() {
    this.#workouts.sort((a, b) => b.duration - a.duration);

    containerWorkouts.innerHTML = "";

    this.#workouts.forEach((work) => this._renderWorkout(work));
    this._sort();
  }
  _resetButton() {
    this.#workouts = [...this.#originalWorkouts];

    containerWorkouts.innerHTML = "";
    this.#workouts.forEach((work) => this._renderWorkout(work));
  }

  _openCloseResetButton() {
    summary.addEventListener("click", () => {
      this.#sorted = !this.#sorted;

      resetButton.style.display = this.#sorted ? "block" : "none";
    });
  }
}

const app = new App();
