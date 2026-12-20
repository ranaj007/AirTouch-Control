import asyncio
import datetime
from pyairtouch import AirTouchModel, connect, AirTouch, api
from flask import jsonify
import json
import os

# API requests give up after this many seconds so callers (the web UI, the iOS
# widget, which has a 10 s limit) get an error instead of hanging.
API_CONNECT_TIMEOUT = 8


async def _connect_with_retry() -> AirTouch:
    while True:
        airtouch = connect(AirTouchModel.AIRTOUCH_4, "192.168.1.104", 9004)
        if await airtouch.init():
            print("Connected to AirTouch")
            return airtouch
        print("Failed to connect to AirTouch")
        print("Retrying connection in 5 seconds...")
        await asyncio.sleep(5)


async def airtouch_connect(timeout: float | None = API_CONNECT_TIMEOUT) -> AirTouch:
    """Connect to the AirTouch, retrying until connected.

    Raises TimeoutError after `timeout` seconds. Pass None to retry forever
    (used by the background monitor).
    """
    try:
        return await asyncio.wait_for(_connect_with_retry(), timeout)
    except TimeoutError:
        print(f"Gave up connecting to AirTouch after {timeout} seconds")
        raise


# Zone temperature-control settings. In Docker, AIRTOUCH_DATA_DIR points at a
# volume so the settings survive container rebuilds.
TEMP_CONTROL_FILE = os.path.join(os.environ.get("AIRTOUCH_DATA_DIR", "."), "temp_control.json")


def load_json_file(file_path):
    if os.path.exists(file_path):
        with open(file_path, "r") as f:
            return json.load(f)
    return {}


async def do_temperature_control():
    airtouch = await airtouch_connect(timeout=None)
    
    temp_control = load_json_file(TEMP_CONTROL_FILE)

    for aircon in airtouch.air_conditioners:
        for zone in aircon.zones:
            if zone.name in temp_control and temp_control[zone.name]:
                print(f"Temp Control: Checking {zone.name}")
                if zone.current_temperature > zone.target_temperature:
                    new_damper = 0
                    print(f"Temp Control: Temperature reached in {zone.name}, closing damper")
                elif zone.target_temperature - zone.current_temperature < 0.5:
                    new_damper = 5
                elif zone.target_temperature - zone.current_temperature < 1:
                    new_damper = 10
                elif zone.target_temperature - zone.current_temperature < 2:
                    new_damper = 25
                else:
                    new_damper = 35
                
                if new_damper != zone.current_damper_percentage:
                    print(f"Temp Control: Setting {zone.name} damper to {new_damper}")
                    await zone.set_damper_percentage(new_damper)
                else:
                    print(f"Temp Control: {zone.name} no adjustment needed")


AC_ON_STATES = {api.AcPowerState.ON, api.AcPowerState.ON_AWAY, api.AcPowerState.SLEEP}


def _enum_name(value):
    return value.name if value is not None else None


async def get_ac_power():
    airtouch = await airtouch_connect()
    ac_power_states = {}
    for aircon in airtouch.air_conditioners:
        ac_power_states[aircon.ac_id] = aircon.power_state.name
    return next(iter(ac_power_states.values())) == "ON"


async def get_ac_status():
    airtouch = await airtouch_connect()
    aircon = airtouch.air_conditioners[0]
    return {
        "ac_power": aircon.power_state in AC_ON_STATES,
        "power_state": _enum_name(aircon.power_state),
        "mode": _enum_name(aircon.active_mode or aircon.selected_mode),
        "current_temp": aircon.current_temperature,
        "target_temp": aircon.target_temperature,
        "min_temp": aircon.min_target_temperature,
        "max_temp": aircon.max_target_temperature,
        "error": aircon.error_info is not None,
    }


async def set_ac(power=None, target_temp=None):
    airtouch = await airtouch_connect()
    aircon = airtouch.air_conditioners[0]

    if power is not None:
        control = api.AcPowerControl.TURN_ON if power else api.AcPowerControl.TURN_OFF
        await aircon.set_power(control)

    if target_temp is not None:
        await aircon.set_target_temperature(float(target_temp))

    return jsonify({"message": "Set AC"}), 200


async def get_off_timer():
    """Return the AC's one-time off timer as "HH:MM", or None if not set."""
    airtouch = await airtouch_connect()
    aircon = airtouch.air_conditioners[0]
    off_time = aircon.next_quick_timer(api.AcTimerType.OFF_TIMER)
    return off_time.strftime("%H:%M") if off_time is not None else None


async def set_off_timer(off_time: datetime.time | None):
    """Set the AC's one-time off timer, or clear it when off_time is None."""
    airtouch = await airtouch_connect()
    aircon = airtouch.air_conditioners[0]

    if off_time is None:
        await aircon.clear_quick_timer(api.AcTimerType.OFF_TIMER)
        return jsonify({"message": "Cleared AC off timer"}), 200

    await aircon.set_quick_timer(api.AcTimerType.OFF_TIMER, off_time)
    return jsonify({"message": f"Set AC off timer to {off_time.strftime('%H:%M')}"}), 200


async def get_zones():
    airtouch = await airtouch_connect()
    zone_states = {}
    zone_percents = {}
    zone_temps = {}
    zone_temp_modes = {}

    temp_control = load_json_file(TEMP_CONTROL_FILE)

    for aircon in airtouch.air_conditioners:
        for zone in aircon.zones:
            zone_states[zone.name] = zone.power_state.name
            zone_percents[zone.name] = zone.current_damper_percentage
            if zone.has_temp_sensor:
                zone_temps[zone.name] = zone.current_temperature
                if zone.control_method.name in temp_control and temp_control[zone.name]:
                    zone_temp_modes[zone.name] = zone.target_temperature
                else:
                    zone_temp_modes[zone.name] = zone.target_temperature * -1

    return {
        "zones": list(zone_percents.keys()),
        "zone_states": zone_states,
        "zone_percents": zone_percents,
        "zone_temps": zone_temps,
        "zone_temp_modes": zone_temp_modes,
        }


async def set_zones(zone_states, zone_percents, zone_temp_modes):
    airtouch = await airtouch_connect()

    temp_control = load_json_file(TEMP_CONTROL_FILE)

    for aircon in airtouch.air_conditioners:

        for zone in aircon.zones:
            if zone.name in zone_states:
                await zone.set_power(api.ZonePowerState[zone_states[zone.name]])

            if zone.name in zone_temp_modes: 
                if zone_temp_modes[zone.name] >= 16:
                    await zone.set_target_temperature(zone_temp_modes[zone.name])
                    temp_control[zone.name] = True
                else:
                    temp_control[zone.name] = False


            if zone.name in zone_percents:
                await zone.set_damper_percentage(zone_percents[zone.name])

    with open(TEMP_CONTROL_FILE, "w") as f:
        json.dump(temp_control, f)

    return jsonify({"message": "Set zones"}), 200


async def set_damper(zone_name, damper):
    airtouch = await airtouch_connect()

    for aircon in airtouch.air_conditioners:
        print(f"AC {aircon.ac_id} is {aircon.power_state}")

        for zone in aircon.zones:
            if zone.name == zone_name:
                await zone.set_damper_percentage(damper)
                return jsonify({"message": f"Set {zone_name} damper to {damper}"}), 200
    return jsonify({"error": f"Zone {zone_name} not found"}), 404


async def control_airtouch(zone_name, temperature):
    # Connect to AirTouch
    airtouch = await airtouch_connect()
    
    found_zone = False

    # Subscribe to AC status updates:
    for aircon in airtouch.air_conditioners:
        print(f"AC {aircon.ac_id} is {aircon.power_state}")

        for zone in aircon.zones:
            if zone.name == zone_name:
                #zone.subscribe(_on_zone_status_updated)
                found_zone = True
                new_damper = 50 if temperature < 25 else 10
                print(f"Setting {zone_name} damper to {new_damper}")
                await zone.set_damper_percentage(new_damper)

    if not found_zone:
        print(f"Zone {zone_name} not found in the following list:")
        for aircon in airtouch.air_conditioners:
            for zone in aircon.zones:
                print(zone.name)

        return jsonify({"error": f"Zone {zone_name} not found"}), 404
    return jsonify({"message": f"Set {zone_name} damper to {new_damper}"}), 200