import { useState, useEffect } from 'react'
import { Container, Button, Row, Col, Form, Spinner } from 'react-bootstrap'
import { Snow, Fire, Droplet, Fan, ArrowRepeat, QuestionCircle, ExclamationTriangleFill, Icon } from 'react-bootstrap-icons';
import LabelRow from './LabelRow';
import RangeRow from './RangeRow';
import ComboRangeRow from './ComboRangeRow';
import TempModeButton from './TempModeButton';

import 'bootstrap/dist/css/bootstrap.min.css';
import './App.css'

interface AcStatus {
  ac_power: boolean;
  power_state: string | null;
  mode: string | null;
  current_temp: number;
  target_temp: number;
  min_temp: number;
  max_temp: number;
  error: boolean;
}

const MODE_ICONS: { [key: string]: { icon: Icon; color: string } } = {
  COOL: { icon: Snow, color: '#3d8bfd' },
  HEAT: { icon: Fire, color: '#fd7e14' },
  DRY: { icon: Droplet, color: '#20c997' },
  FAN: { icon: Fan, color: '#6c757d' },
  AUTO: { icon: ArrowRepeat, color: '#6f42c1' },
};

function ModeIcon({ mode }: { mode: string }) {
  const { icon: ModeGlyph, color } = MODE_ICONS[mode] ?? { icon: QuestionCircle, color: '#6c757d' };
  return <ModeGlyph color={color} title={`Mode: ${mode.toLowerCase()}`} />;
}

function App() {
  const [data, setData] = useState(['test', 'test2']);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [acPower, setAcPower] = useState(false);
  const [acTemp, setAcTemp] = useState(20);
  const [acStatus, setAcStatus] = useState<AcStatus | null>(null);
  const [acBusy, setAcBusy] = useState(false);
  const [zoneStates, setZoneStates] = useState<{ [key: string]: boolean }>({});
  const [zonePercentages, setZonePercentages] = useState<{ [key: string]: number }>({});
  const [zoneTemps, setZoneTemps] = useState<{ [key: string]: number }>({});
  const [zoneTempModes, setZoneTempModes] = useState<{ [key: string]: number }>({ 'Master': 20, 'Bed2': 20, 'Bed3': 20 });
  const [ventTotal, setVentTotal] = useState(0);
  const [buttonText, setButtonText] = useState('Set Vents');

  const thumbColor = ventTotal >= 100 ? '#5fc998' : '#61a1fe';

  const getStateColor = (zoneState: boolean) => {
    if (zoneState) {
      return 'primary';
    } else {
      return 'secondary';
    }
  };

  const fetchAcStatus = async () => {
    try {
      const response = await fetch('api/get_ac_status');
      if (!response.ok) {
        throw new Error(`Error: ${response.status}`);
      }
      const result: AcStatus = await response.json();
      setAcStatus(result);
      setAcPower(result.ac_power);
      setAcTemp(result.target_temp);
    } catch (error: any) {
      setError(error.message);
    }
  };

  const setAc = async (body: { ac_power?: boolean; target_temp?: number }) => {
    setAcBusy(true);
    try {
      const response = await fetch('api/set_ac', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        throw new Error(`Error: ${response.status}`);
      }
    } catch (error: any) {
      setError(error.message);
    }
    await fetchAcStatus();
    setAcBusy(false);
  };

  const toggleAcPower = () => {
    const newPower = !acPower;
    setAcPower(newPower);
    setAc({ ac_power: newPower });
  };

  const commitAcTemp = () => {
    if (acStatus && acTemp !== acStatus.target_temp) {
      setAc({ target_temp: acTemp });
    }
  };

  const refreshAll = () => {
    fetchData();
    fetchAcStatus();
  };

  const fetchData = async () => {
    try {
      const response = await fetch('api/get_zones');
      if (!response.ok) {
        throw new Error(`Error: ${response.status}`);
      }
      const result = await response.json();
      setData(result['zones']);
      setZoneStates(result['zone_states']);
      setZonePercentages(result['zone_percents']);
      setZoneTemps(result['zone_temps']);
      console.log(result['zone_temp_modes']);
      setZoneTempModes(result['zone_temp_modes']);
    } catch (error: any) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const setZones = async () => {
    setButtonText('Waiting...');
    try {
      const response = await fetch('api/set_zones', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          {
            'zone_states': zoneStates,
            'zone_percents': zonePercentages,
            'zone_temp_modes': zoneTempModes
          }),
      });
      if (!response.ok) {
        throw new Error(`Error: ${response.status}`);
      }
    } catch (error: any) {
      setError(error.message);
    }
    setButtonText('Set Vents');
  };

  const setZoneState = (zone: string) => {
    setZoneStates({
      ...zoneStates,
      [zone]: !zoneStates[zone],
    });
  }

  const setZonePercent = (zone: string, percent: number) => {
    setZonePercentages({
      ...zonePercentages,
      [zone]: percent,
    });
  };

  const setZoneTempMode = (zone: string, temp: number) => {
    setZoneTempModes({
      ...zoneTempModes,
      [zone]: temp,
    });
  };

  const calcVentTotal = () => {
    let total = 0;
    for (const zone in zonePercentages) {
      if (zoneStates[zone]) {
        total += zonePercentages[zone];
      }
    }
    total = Math.min(total, 100);
    setVentTotal(total);
  }

  useEffect(() => {
    refreshAll();
  }, []);

  useEffect(() => {
    calcVentTotal();
  }, [zoneStates, zonePercentages]);

  useEffect(() => {
    console.log(error);
  }, [error]);

  return (
    <Container className="mx-0">
      <h1>AirTouch Controller</h1>
      {loading && <p>Loading...</p>}
      <LabelRow
        leftLabel='Power'
        rightLabel='Temp'
      />

      <Row className="mb-2 align-items-center">
        <RangeRow
          labelText={
            <span className="ac-label">
              AC
              {acStatus?.mode && <ModeIcon mode={acStatus.mode} />}
              {acStatus?.error && <ExclamationTriangleFill className="text-danger" title="AC error" />}
              {acBusy && <Spinner animation="border" size="sm" role="status" aria-label="Updating" />}
            </span>
          }
          value={acTemp}
          unit="°C"
          showButton={true}
          tempSensor={acStatus?.current_temp}
          variant={acPower ? 'primary' : 'secondary'}
          onClick={toggleAcPower}
          buttonState={acPower}
          disabled={acBusy || !acStatus}
        />
        <Col className="ps-3">
          <Form.Range
            value={acTemp}
            min={acStatus?.min_temp ?? 16}
            max={acStatus?.max_temp ?? 32}
            onChange={(e) => setAcTemp(parseInt(e.target.value))}
            onMouseUp={commitAcTemp}
            onTouchEnd={commitAcTemp}
            onKeyUp={commitAcTemp}
            disabled={!acPower || acBusy}
          />
        </Col>
        <Col xs="1"></Col>
      </Row>

      <LabelRow
        leftLabel='Zone'
        rightLabel='Vent'
      />

      <Row>
        <RangeRow
          labelText='Total'
          value={ventTotal}
        />

        <Col className="ps-3">
          <Form.Range
            className='custom-range'
            style={{
              '--thumb-color': thumbColor,
            } as React.CSSProperties}
            value={ventTotal}
            min={0}
            max={100}
            step={5}
          />
        </Col>
        <Col xs="1"></Col>
      </Row>

      <Row>
        {data && (
          <Col>
            {data.map((zone: any) => (
              <Row key={zone} className="mb-2 align-items-center">
                {true &&
                  <ComboRangeRow
                    zone={zone}
                    labelText=
                    {
                      Object.keys(zoneTempModes).includes(zone) ?
                        <TempModeButton zone={zone} zoneTempModes={zoneTempModes} setZoneTempMode={setZoneTempMode} />
                        : zone
                    }
                    zoneStates={zoneStates}
                    zonePercentages={zonePercentages}
                    zoneTempModes={zoneTempModes}
                    zoneTemps={zoneTemps}
                    buttonText={buttonText}
                    setZoneState={setZoneState}
                    setZonePercent={setZonePercent}
                    setZoneTempMode={setZoneTempMode}
                    getStateColor={getStateColor}
                  />
                }

                {/* {zoneTempModes[zone] >= 16 &&
                  <TempRangeRow
                    zone={zone}
                    zoneStates={zoneStates}
                    zoneTemps={zoneTemps}
                    zoneTempModes={zoneTempModes}
                    buttonText={buttonText}
                    setZoneState={setZoneState}
                    setZoneValue={setZoneTempMode}
                    getStateColor={getStateColor}
                  />
                } */}
              </Row>
            ))}
          </Col>
        )}
      </Row>

      <Row className="justify-content-center">
        <Col xs="auto">
          <Button
            onClick={setZones}
            disabled={ventTotal < 100}
          >
            {buttonText}
          </Button>
        </Col>
        <Col xs="auto">
          <Button variant='success' onClick={refreshAll}>
            ↻
          </Button>
        </Col>

      </Row>
      <div className="git-hash">
        <div>Branch: {import.meta.env.VITE_COMMIT_BRANCH}</div>
        <div>Hash: {import.meta.env.VITE_COMMIT_HASH}</div>
      </div>
    </Container>
  )
}

export default App
