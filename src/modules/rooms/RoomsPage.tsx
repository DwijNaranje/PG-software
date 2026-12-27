import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { BedDouble, Building2, DoorOpen, Pencil, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { supabase } from "../../lib/supabase";

type Floor = { id: string; name: string; floor_number: number | null };
type Room = { id: string; floor_id: string; room_number: string; room_type: string | null; sharing_capacity: number; default_monthly_rent: number; default_deposit: number; status: "active" | "maintenance" | "inactive" };
type Bed = { id: string; room_id: string; bed_number: string; operational_status: "available" | "maintenance" | "inactive" };
type Allocation = { bed_id: string; status: string };

export function RoomsPage() {
  const { organizationId, role, organizationName } = useAuth();
  const canManage = role === "owner" || role === "manager";
  const propertyName = organizationName?.trim() || "Your property";
  const [propertyId, setPropertyId] = useState("");
  const [floors, setFloors] = useState<Floor[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [occupiedBedIds, setOccupiedBedIds] = useState<Set<string>>(new Set());
  const [selectedFloor, setSelectedFloor] = useState("all");
  const [bedStatusFilter, setBedStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showFloorForm, setShowFloorForm] = useState(false);
  const [showRoomForm, setShowRoomForm] = useState(false);
  const [showBedForm, setShowBedForm] = useState(false);
  const [floorForm, setFloorForm] = useState({ name: "", floor_number: "" });
  const [roomForm, setRoomForm] = useState({ floor_id: "", room_number: "", room_type: "", default_monthly_rent: "", default_deposit: "" });
  const [bedForm, setBedForm] = useState({ room_id: "", bed_number: "" });
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editRoomForm, setEditRoomForm] = useState({ floor_id: "", room_number: "", room_type: "", sharing_capacity: "1", default_monthly_rent: "0", default_deposit: "0", status: "active" as Room["status"] });

  const load = useCallback(async () => {
    if (!supabase || !organizationId) {
      setError("Your account is not linked to the property.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const propertyResult = await supabase.from("properties").select("id,name,status").eq("organization_id", organizationId).eq("status", "active").limit(1).maybeSingle();
    if (propertyResult.error) {
      setError(propertyResult.error.message);
      setLoading(false);
      return;
    }
    if (!propertyResult.data) {
      setError("No active property is configured. Set up the property profile first.");
      setPropertyId("");
      setLoading(false);
      return;
    }
    const pid = propertyResult.data.id as string;
    setPropertyId(pid);
    const [floorResult, roomResult, bedResult] = await Promise.all([
      supabase.from("floors").select("id,name,floor_number").eq("organization_id", organizationId).eq("property_id", pid).order("floor_number", { ascending: true, nullsFirst: true }).order("name"),
      supabase.from("rooms").select("id,floor_id,room_number,room_type,sharing_capacity,default_monthly_rent,default_deposit,status").eq("organization_id", organizationId).eq("property_id", pid).order("room_number"),
      supabase.from("beds").select("id,room_id,bed_number,operational_status").eq("organization_id", organizationId).eq("property_id", pid).order("bed_number")
    ]);
    const firstError = floorResult.error || roomResult.error || bedResult.error;
    if (firstError) {
      setError(firstError.message);
      setLoading(false);
      return;
    }
    const nextFloors = (floorResult.data || []) as Floor[];
    const nextRooms = (roomResult.data || []) as Room[];
    const nextBeds = (bedResult.data || []) as Bed[];
    setFloors(nextFloors);
    setRooms(nextRooms);
    setBeds(nextBeds);
    if (nextFloors.length) setRoomForm(current => ({ ...current, floor_id: nextFloors.some(f => f.id === current.floor_id) ? current.floor_id : nextFloors[0].id }));
    if (nextRooms.length) setBedForm(current => ({ ...current, room_id: nextRooms.some(r => r.id === current.room_id) ? current.room_id : nextRooms[0].id }));
    if (nextBeds.length) {
      const allocationResult = await supabase.from("resident_allocations").select("bed_id,status").eq("organization_id", organizationId).eq("status", "active").in("bed_id", nextBeds.map(b => b.id));
      if (allocationResult.error) setError(allocationResult.error.message);
      else setOccupiedBedIds(new Set(((allocationResult.data || []) as Allocation[]).map(a => a.bed_id)));
    } else setOccupiedBedIds(new Set());
    setLoading(false);
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  const matchesBedFilter = useCallback((bed: Bed) => {
    if (bedStatusFilter === "all") return true;
    if (bedStatusFilter === "occupied") return occupiedBedIds.has(bed.id);
    if (bedStatusFilter === "available") return bed.operational_status === "available" && !occupiedBedIds.has(bed.id);
    if (bedStatusFilter === "maintenance") return bed.operational_status === "maintenance" && !occupiedBedIds.has(bed.id);
    if (bedStatusFilter === "unavailable") return bed.operational_status === "inactive" && !occupiedBedIds.has(bed.id);
    return true;
  }, [bedStatusFilter, occupiedBedIds]);
  const filteredRooms = useMemo(() => rooms.filter(room =>
    (selectedFloor === "all" || room.floor_id === selectedFloor) &&
    (bedStatusFilter === "all" || beds.some(bed => bed.room_id === room.id && matchesBedFilter(bed)))
  ), [rooms, selectedFloor, bedStatusFilter, beds, matchesBedFilter]);
  const filteredBedCount = useMemo(() => beds.filter(matchesBedFilter).length, [beds, matchesBedFilter]);
  const totals = useMemo(() => ({
    rooms: rooms.length,
    beds: beds.length,
    occupied: beds.filter(b => occupiedBedIds.has(b.id)).length,
    available: beds.filter(b => b.operational_status === "available" && !occupiedBedIds.has(b.id)).length
  }), [rooms, beds, occupiedBedIds]);

  const addFloor = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !organizationId || !propertyId) return;
    setSaving(true); setError(""); setSuccess("");
    const { error: insertError } = await supabase.from("floors").insert({
      organization_id: organizationId, property_id: propertyId, name: floorForm.name.trim(),
      floor_number: floorForm.floor_number === "" ? null : Number(floorForm.floor_number)
    });
    if (insertError) setError(insertError.message);
    else { setSuccess("Floor added."); setFloorForm({ name: "", floor_number: "" }); setShowFloorForm(false); await load(); }
    setSaving(false);
  };

  const addRoom = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !organizationId || !propertyId) return;
    setSaving(true); setError(""); setSuccess("");
    const { error: insertError } = await supabase.from("rooms").insert({
      organization_id: organizationId, property_id: propertyId, floor_id: roomForm.floor_id,
      room_number: roomForm.room_number.trim(), room_type: roomForm.room_type.trim() || null, sharing_capacity: 1,
      default_monthly_rent: Number(roomForm.default_monthly_rent || 0),
      default_deposit: Number(roomForm.default_deposit || 0), status: "active"
    });
    if (insertError) setError(insertError.message);
    else { setSuccess("Room added."); setRoomForm(current => ({ ...current, room_number: "", room_type: "", default_monthly_rent: "", default_deposit: "" })); setShowRoomForm(false); await load(); }
    setSaving(false);
  };

  const addBed = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !organizationId || !propertyId) return;
    const room = rooms.find(r => r.id === bedForm.room_id);
    if (!room) return;
    setSaving(true); setError(""); setSuccess("");
    const { error: insertError } = await supabase.from("beds").insert({
      organization_id: organizationId, property_id: propertyId, room_id: room.id,
      bed_number: bedForm.bed_number.trim(), operational_status: "available"
    });
    if (insertError) setError(insertError.message);
    else { setSuccess("Bed added."); setBedForm(current => ({ ...current, bed_number: "" })); setShowBedForm(false); await load(); }
    setSaving(false);
  };

  const removeFloor = async (floor: Floor) => {
    if (!supabase || !organizationId) return;
    const { count, error: checkError } = await supabase.from("rooms").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).eq("floor_id", floor.id);
    if (checkError) { setError(checkError.message); return; }
    if ((count || 0) > 0) { setError(`Cannot remove "${floor.name}" yet. Remove its rooms first.`); return; }
    if (!window.confirm(`Remove floor "${floor.name}"? This cannot be undone.`)) return;
    const { error: deleteError } = await supabase.from("floors").delete().eq("id", floor.id).eq("organization_id", organizationId);
    if (deleteError) setError(deleteError.message);
    else { setSuccess(`Floor "${floor.name}" removed.`); if (selectedFloor === floor.id) setSelectedFloor("all"); await load(); }
  };

  const removeRoom = async (room: Room) => {
    if (!supabase || !organizationId) return;
    const [{ count: bedCount, error: bedCheckError }, { count: allocationCount, error: allocationCheckError }] = await Promise.all([
      supabase.from("beds").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).eq("room_id", room.id),
      supabase.from("resident_allocations").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).eq("room_id", room.id)
    ]);
    if (bedCheckError || allocationCheckError) { setError(bedCheckError?.message || allocationCheckError?.message || "Could not verify room dependencies."); return; }
    if ((bedCount || 0) > 0) { setError(`Cannot remove room ${room.room_number}. Remove its beds first.`); return; }
    if ((allocationCount || 0) > 0) { setError(`Room ${room.room_number} has resident allocation history and cannot be deleted. Mark it inactive instead.`); return; }
    if (!window.confirm(`Permanently remove room ${room.room_number}?`)) return;
    const { error: deleteError } = await supabase.from("rooms").delete().eq("id", room.id).eq("organization_id", organizationId);
    if (deleteError) setError(deleteError.message);
    else { setSuccess(`Room ${room.room_number} removed.`); await load(); }
  };

  const removeBed = async (bed: Bed) => {
    if (!supabase || !organizationId) return;
    const { count, error: checkError } = await supabase.from("resident_allocations").select("id", { count: "exact", head: true }).eq("organization_id", organizationId).eq("bed_id", bed.id);
    if (checkError) { setError(checkError.message); return; }
    if ((count || 0) > 0) { setError(`Bed ${bed.bed_number} has resident allocation history and cannot be deleted. Mark it inactive instead.`); return; }
    if (!window.confirm(`Permanently remove bed ${bed.bed_number}?`)) return;
    const { error: deleteError } = await supabase.from("beds").delete().eq("id", bed.id).eq("organization_id", organizationId);
    if (deleteError) setError(deleteError.message);
    else { setSuccess(`Bed ${bed.bed_number} removed.`); await load(); }
  };

  const beginEditRoom = (room: Room) => {
    setEditingRoomId(room.id);
    setEditRoomForm({
      floor_id: room.floor_id,
      room_number: room.room_number,
      room_type: room.room_type || "",
      sharing_capacity: String(room.sharing_capacity || 1),
      default_monthly_rent: String(room.default_monthly_rent ?? 0),
      default_deposit: String(room.default_deposit ?? 0),
      status: room.status
    });
    setError(""); setSuccess("");
  };

  const saveRoomDetails = async (event: FormEvent, room: Room) => {
    event.preventDefault();
    if (!supabase || !organizationId) return;
    const capacity = Number(editRoomForm.sharing_capacity);
    const rent = Number(editRoomForm.default_monthly_rent);
    const deposit = Number(editRoomForm.default_deposit);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 20 || rent < 0 || deposit < 0) {
      setError("Enter a sharing capacity from 1 to 20 and valid non-negative rent and deposit amounts.");
      return;
    }
    setSaving(true); setError(""); setSuccess("");
    const { error: updateError } = await supabase.from("rooms").update({
      floor_id: editRoomForm.floor_id,
      room_number: editRoomForm.room_number.trim(),
      room_type: editRoomForm.room_type.trim() || null,
      sharing_capacity: capacity,
      default_monthly_rent: rent,
      default_deposit: deposit,
      status: editRoomForm.status
    }).eq("id", room.id).eq("organization_id", organizationId);
    if (updateError) setError(updateError.message);
    else {
      setSuccess(`Room ${editRoomForm.room_number.trim()} updated. Default rent and deposit apply to future resident allocations; existing resident agreements and invoices are unchanged.`);
      setEditingRoomId(null);
      await load();
    }
    setSaving(false);
  };

  const updateRoomStatus = async (room: Room, status: Room["status"]) => {
    if (!supabase || !organizationId) return;
    setError(""); setSuccess("");
    const { error: updateError } = await supabase.from("rooms").update({ status }).eq("id", room.id).eq("organization_id", organizationId);
    if (updateError) setError(updateError.message);
    else { setSuccess("Room status updated."); await load(); }
  };

  const updateBedStatus = async (bed: Bed, status: Bed["operational_status"]) => {
    if (!supabase || !organizationId) return;
    if (occupiedBedIds.has(bed.id) && status !== "available") {
      setError("This bed is currently occupied. Move or check out the resident before changing its status.");
      return;
    }
    setError(""); setSuccess("");
    const { error: updateError } = await supabase.from("beds").update({ operational_status: status }).eq("id", bed.id).eq("organization_id", organizationId);
    if (updateError) setError(updateError.message);
    else { setSuccess("Bed status updated."); await load(); }
  };

  const floorName = (id: string) => floors.find(f => f.id === id)?.name || "Floor";
  const roomBeds = (roomId: string) => beds.filter(b => b.room_id === roomId);

  return (
    <section className="module-page">
      <div className="page-heading">
        <div><div className="eyebrow">{propertyName.toUpperCase()} / WORKSPACE</div><h1>Rooms & beds</h1><p>Set up floors, rooms and individual beds for your property.</p></div>
        <button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14} /> {loading ? "Refreshing…" : "Refresh"}</button>
      </div>
      {error && <div className="module-alert" role="alert">{error}</div>}
      {success && <div className="module-success" role="status">{success}</div>}
      <div className="rooms-stats-grid">
        <div className="rooms-stat-card"><span>Total rooms</span><strong>{totals.rooms}</strong><small>Across all floors</small></div>
        <div className="rooms-stat-card"><span>Total beds</span><strong>{totals.beds}</strong><small>Configured inventory</small></div>
        <div className="rooms-stat-card"><span>Occupied beds</span><strong>{totals.occupied}</strong><small>Active resident allocations</small></div>
        <div className="rooms-stat-card"><span>Available beds</span><strong>{totals.available}</strong><small>Ready for allocation</small></div>
      </div>
      <div className="rooms-toolbar">
        <div><h2>Property inventory</h2><p>All rooms and beds belong to {propertyName}.</p></div>
        {canManage && <div className="rooms-toolbar-actions">
          <button className="secondary-button" onClick={() => { setShowFloorForm(v => !v); setShowRoomForm(false); setShowBedForm(false); }}><Plus size={14} /> Add floor</button>
          <button className="secondary-button" disabled={!floors.length} onClick={() => { setShowRoomForm(v => !v); setShowFloorForm(false); setShowBedForm(false); }}><Plus size={14} /> Add room</button>
          <button className="primary-button" disabled={!rooms.length} onClick={() => { setShowBedForm(v => !v); setShowFloorForm(false); setShowRoomForm(false); }}><Plus size={14} /> Add bed</button>
        </div>}
      </div>

      {floors.length > 0 && <div className="rooms-floor-manager">
        <div className="rooms-floor-manager-heading"><div><h2>Floors</h2><p>Remove a floor only after all rooms have been removed.</p></div><span>{floors.length} floor{floors.length === 1 ? "" : "s"}</span></div>
        <div className="rooms-floor-list">{floors.map(floor => <div className="rooms-floor-row" key={floor.id}><div><strong>{floor.name}</strong><span>{rooms.filter(room => room.floor_id === floor.id).length} rooms</span></div>{canManage && <button type="button" className="rooms-delete-button" onClick={() => void removeFloor(floor)} title={`Remove ${floor.name}`}><Trash2 size={14} /> Remove floor</button>}</div>)}</div>
      </div>}

      {showFloorForm && <form className="module-form-card rooms-form-card" onSubmit={addFloor}>
        <div className="module-form-heading"><div><h2>Add floor</h2><p>Create a floor or building level.</p></div><button type="button" className="secondary-button" onClick={() => setShowFloorForm(false)}><X size={14} /> Close</button></div>
        <div className="module-form-grid"><label>Floor name<input required maxLength={60} placeholder="e.g. Ground floor" value={floorForm.name} onChange={e => setFloorForm(v => ({ ...v, name: e.target.value }))} /></label><label>Floor number<input type="number" min="0" max="100" placeholder="0" value={floorForm.floor_number} onChange={e => setFloorForm(v => ({ ...v, floor_number: e.target.value }))} /></label></div>
        <div className="module-form-actions"><button className="primary-button" disabled={saving}><Save size={14} /> {saving ? "Saving…" : "Save floor"}</button></div>
      </form>}

      {showRoomForm && <form className="module-form-card rooms-form-card" onSubmit={addRoom}>
        <div className="module-form-heading"><div><h2>Add room</h2><p>Enter room details and default pricing.</p></div><button type="button" className="secondary-button" onClick={() => setShowRoomForm(false)}><X size={14} /> Close</button></div>
        <div className="module-form-grid"><label>Floor<select required value={roomForm.floor_id} onChange={e => setRoomForm(v => ({ ...v, floor_id: e.target.value }))}>{floors.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label><label>Room number / name<input required maxLength={30} placeholder="e.g. 101" value={roomForm.room_number} onChange={e => setRoomForm(v => ({ ...v, room_number: e.target.value }))} /></label><label>Room type<input maxLength={50} placeholder="Single / Double / Triple" value={roomForm.room_type} onChange={e => setRoomForm(v => ({ ...v, room_type: e.target.value }))} /></label><label>Default monthly rent (₹)<input type="number" min="0" step="0.01" value={roomForm.default_monthly_rent} onChange={e => setRoomForm(v => ({ ...v, default_monthly_rent: e.target.value }))} /></label><label>Default deposit (₹)<input type="number" min="0" step="0.01" value={roomForm.default_deposit} onChange={e => setRoomForm(v => ({ ...v, default_deposit: e.target.value }))} /></label></div>
        <div className="module-form-actions"><button className="primary-button" disabled={saving}><Save size={14} /> {saving ? "Saving…" : "Save room"}</button></div>
      </form>}

      {showBedForm && <form className="module-form-card rooms-form-card" onSubmit={addBed}>
        <div className="module-form-heading"><div><h2>Add bed</h2><p>Add an individually assignable bed to a room.</p></div><button type="button" className="secondary-button" onClick={() => setShowBedForm(false)}><X size={14} /> Close</button></div>
        <div className="module-form-grid"><label>Room<select required value={bedForm.room_id} onChange={e => setBedForm(v => ({ ...v, room_id: e.target.value }))}>{rooms.map(r => <option key={r.id} value={r.id}>{r.room_number} · {floorName(r.floor_id)}</option>)}</select></label><label>Bed number / label<input required maxLength={30} placeholder="e.g. A / Bed 1" value={bedForm.bed_number} onChange={e => setBedForm(v => ({ ...v, bed_number: e.target.value }))} /></label></div>
        <div className="module-form-actions"><button className="primary-button" disabled={saving}><Save size={14} /> {saving ? "Saving…" : "Save bed"}</button></div>
      </form>}

      <div className="rooms-filter-row">
        <div className="rooms-filter-controls">
          <label>Show rooms<select value={selectedFloor} onChange={e => setSelectedFloor(e.target.value)}><option value="all">All floors</option>{floors.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
          <label>Bed status<select value={bedStatusFilter} onChange={e => setBedStatusFilter(e.target.value)}>
            <option value="all">All beds</option><option value="occupied">Occupied</option><option value="available">Available</option><option value="maintenance">Under maintenance</option><option value="unavailable">Unavailable</option>
          </select></label>
        </div>
        <span>{filteredBedCount} matching bed{filteredBedCount === 1 ? "" : "s"} · {filteredRooms.length} room{filteredRooms.length === 1 ? "" : "s"}</span>
      </div>

      {loading ? <div className="module-loading">Loading rooms and beds…</div> : floors.length === 0 ? (
        <div className="module-empty"><div className="module-empty-icon"><Building2 size={25} /></div><h2>No floors configured</h2><p>Start by adding the floors in {propertyName}, then add rooms and beds.</p>{canManage && <button className="primary-button" onClick={() => setShowFloorForm(true)}><Plus size={14} /> Add first floor</button>}</div>
      ) : filteredRooms.length === 0 ? (
        <div className="module-empty"><div className="module-empty-icon"><DoorOpen size={25} /></div><h2>No rooms on this floor</h2><p>Add a room to begin setting up bed inventory.</p>{canManage && <button className="primary-button" onClick={() => { setRoomForm(v => ({ ...v, floor_id: selectedFloor === "all" ? floors[0].id : selectedFloor })); setShowRoomForm(true); }}><Plus size={14} /> Add first room</button>}</div>
      ) : (
        <div className="rooms-list">{filteredRooms.map(room => {
          const roomBedList = roomBeds(room.id);
          const occupied = roomBedList.filter(b => occupiedBedIds.has(b.id)).length;
          return <article className="room-inventory-card" key={room.id}>
            <div className="room-inventory-heading"><div className="room-inventory-icon"><DoorOpen size={19} /></div><div className="room-inventory-title"><h3>Room {room.room_number}</h3><p>{floorName(room.floor_id)}{room.room_type ? " · " + room.room_type : ""} · {room.sharing_capacity || 1}-sharing · ₹{Number(room.default_monthly_rent || 0).toLocaleString("en-IN")}/month</p></div><span className={"room-status-chip " + room.status}>{room.status}</span>{canManage && <select aria-label={"Change status for room " + room.room_number} value={room.status} onChange={e => void updateRoomStatus(room, e.target.value as Room["status"])}><option value="active">Active</option><option value="maintenance">Maintenance</option><option value="inactive">Inactive</option></select>}</div>
            {canManage && <div className="rooms-entity-actions"><button type="button" className="secondary-button" onClick={() => editingRoomId === room.id ? setEditingRoomId(null) : beginEditRoom(room)}><Pencil size={13} /> {editingRoomId === room.id ? "Close edit" : "Edit room"}</button><button type="button" className="rooms-delete-button" onClick={() => void removeRoom(room)}><Trash2 size={13} /> Remove room</button></div>}
            {editingRoomId === room.id && <form className="module-form-card rooms-form-card" onSubmit={event => void saveRoomDetails(event, room)}>
              <div className="module-form-heading"><div><h2>Edit room {room.room_number}</h2><p>Update room layout, sharing and pricing defaults.</p></div><button type="button" className="secondary-button" onClick={() => setEditingRoomId(null)}><X size={14} /> Close</button></div>
              <div className="module-form-grid">
                <label>Floor<select required value={editRoomForm.floor_id} onChange={e => setEditRoomForm(v => ({ ...v, floor_id: e.target.value }))}>{floors.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
                <label>Room number / name<input required maxLength={30} value={editRoomForm.room_number} onChange={e => setEditRoomForm(v => ({ ...v, room_number: e.target.value }))} /></label>
                <label>Room type<input maxLength={50} placeholder="Standard / AC / Non-AC" value={editRoomForm.room_type} onChange={e => setEditRoomForm(v => ({ ...v, room_type: e.target.value }))} /></label>
                <label>Sharing capacity<input type="number" required min="1" max="20" step="1" value={editRoomForm.sharing_capacity} onChange={e => setEditRoomForm(v => ({ ...v, sharing_capacity: e.target.value }))} /><small>Maximum residents intended for this room.</small></label>
                <label>Default monthly rent per resident (₹)<input type="number" required min="0" step="0.01" value={editRoomForm.default_monthly_rent} onChange={e => setEditRoomForm(v => ({ ...v, default_monthly_rent: e.target.value }))} /></label>
                <label>Default security deposit (₹)<input type="number" required min="0" step="0.01" value={editRoomForm.default_deposit} onChange={e => setEditRoomForm(v => ({ ...v, default_deposit: e.target.value }))} /></label>
                <label>Room status<select value={editRoomForm.status} onChange={e => setEditRoomForm(v => ({ ...v, status: e.target.value as Room["status"] }))}><option value="active">Active</option><option value="maintenance">Maintenance</option><option value="inactive">Inactive</option></select></label>
              </div>
              <div className="module-form-actions"><button className="primary-button" disabled={saving}><Save size={14} /> {saving ? "Saving…" : "Save room details"}</button></div>
            </form>}
            <div className="room-bed-summary"><span>{roomBedList.length} beds</span><span>{occupied} occupied</span><span>{roomBedList.filter(b => b.operational_status === "available" && !occupiedBedIds.has(b.id)).length} available</span></div>
            <div className="bed-inventory-grid">{roomBedList.filter(matchesBedFilter).length ? roomBedList.filter(matchesBedFilter).map(bed => {
              const isOccupied = occupiedBedIds.has(bed.id);
              const bedStatus = isOccupied ? "occupied" : bed.operational_status;
              return <div className={"bed-inventory-item " + bedStatus} key={bed.id}><BedDouble size={16} /><div><strong>{bed.bed_number}</strong><span>{bedStatus}</span></div>{canManage && !isOccupied && <select aria-label={"Change status for bed " + bed.bed_number} value={bed.operational_status} onChange={e => void updateBedStatus(bed, e.target.value as Bed["operational_status"])}><option value="available">Available</option><option value="maintenance">Maintenance</option><option value="inactive">Inactive</option></select>}{canManage && !isOccupied && <button type="button" className="rooms-icon-delete" aria-label={"Remove bed " + bed.bed_number} title="Remove bed" onClick={() => void removeBed(bed)}><Trash2 size={13} /></button>}</div>;
            }) : <p className="rooms-no-beds">{roomBedList.length ? "No beds match this status filter." : "No beds added to this room yet."}</p>}</div>
            {canManage && <button className="rooms-add-bed-link" onClick={() => { setBedForm({ room_id: room.id, bed_number: "" }); setShowBedForm(true); setShowFloorForm(false); setShowRoomForm(false); }}><Plus size={13} /> Add bed to this room</button>}
          </article>;
        })}</div>
      )}
      <p className="module-footnote">Bed occupancy is calculated from active resident allocations. Occupied beds cannot be deleted. Inventory with resident allocation history is protected; mark it inactive instead.</p>
    </section>
  );
}
