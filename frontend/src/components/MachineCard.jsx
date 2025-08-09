import React from 'react';

const MachineCard = ({ machine }) => {
  return (
    <div className="bg-white p-6 rounded-lg shadow-lg hover:shadow-xl transition-shadow duration-300 cursor-pointer">
      <h2 className="text-xl font-semibold text-gray-800">{machine}</h2>
      <p className="text-sm text-gray-500 mt-2">Click to view details</p>
    </div>
  );
};

export default MachineCard;