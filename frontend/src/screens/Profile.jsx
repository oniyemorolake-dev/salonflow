import { money } from '../api';

export default function Profile({ user }) {
  const isOwner = user.role === 'owner';
  return (
    <div>
      <h1>My Profile</h1>
      <div className="card">
        <dl className="details">
          <dt>Name</dt>
          <dd>{user.name}</dd>
          <dt>Email</dt>
          <dd>{user.email}</dd>
          <dt>Role</dt>
          <dd className="cap">{user.role}</dd>
          <dt>Hourly rate</dt>
          <dd>{user.hourly_rate == null ? 'Not set' : `${money(user.hourly_rate)}/hr`}</dd>
        </dl>
        <p className="muted small">
          {isOwner
            ? 'You can change names, roles, rates and passwords in the Admin console.'
            : 'To change your name, rate or password, ask the salon owner.'}
        </p>
      </div>
    </div>
  );
}
